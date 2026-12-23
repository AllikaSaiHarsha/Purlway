import { Message } from './models/Message.js';
import { useMongo } from './db.js';

const HISTORY_SIZE = 100;

// Only populated on servers without a configured database.
export const messageStore = new Map();
export const historyEvictedRooms = new Set();
// Activity counts are independent from the bounded 100-message history cache.
export const activityStore = new Map();

function recordActivity(msg) {
  let days = activityStore.get(msg.room);
  if (!days) {
    days = new Map();
    activityStore.set(msg.room, days);
  }
  const day = msg.createdAt.slice(0, 10);
  let counts = days.get(day);
  if (!counts) {
    counts = new Map();
    days.set(day, counts);
  }
  counts.set(msg.username, (counts.get(msg.username) || 0) + 1);
  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  for (const key of days.keys()) if (key < cutoff) days.delete(key);
}

export async function persistMessage(msg) {
  if (useMongo()) {
    const { id, ...fields } = msg;
    await Message.create({ mid: id, ...fields });
    return;
  }

  const messages = messageStore.get(msg.room) || [];
  messages.push(msg);
  if (messages.length > HISTORY_SIZE) {
    messages.splice(0, messages.length - HISTORY_SIZE);
    historyEvictedRooms.add(msg.room);
  }
  messageStore.set(msg.room, messages);
  recordActivity(msg);
}

function toggleInMemory(room, messageId, emoji, username) {
  const msg = messageStore.get(room)?.find(m => m.id === messageId);
  if (!msg) return null;
  const current = msg.reactions || [];
  const existing = current.find(r => r.emoji === emoji);
  if (!existing) {
    msg.reactions = [...current, { emoji, users: [username] }];
  } else {
    const users = existing.users.includes(username)
      ? existing.users.filter(u => u !== username)
      : [...existing.users, username];
    msg.reactions = users.length
      ? current.map(r => r === existing ? { emoji, users } : r)
      : current.filter(r => r !== existing);
  }
  return msg.reactions;
}

function legacyAwareSelector(room, messageId) {
  const alternatives = [{ mid: messageId }];
  if (/^[a-f\d]{24}$/i.test(messageId)) {
    alternatives.push({ mid: { $exists: false }, _id: messageId });
  }
  return { room, $or: alternatives };
}

// One document update handles both the first reaction and subsequent toggles.
// A concurrent first reaction can no longer overwrite a different user's vote.
export async function toggleReaction(room, messageId, emoji, username) {
  if (!useMongo()) return toggleInMemory(room, messageId, emoji, username);

  const members = { $ifNull: ['$$item.users', []] };
  const actor = { $literal: username };
  const nextUsers = {
    $cond: [
      { $in: [actor, members] },
      { $setDifference: [members, [actor]] },
      { $concatArrays: [members, [actor]] }
    ]
  };
  const updated = {
    $map: {
      input: '$reactions',
      as: 'item',
      in: { $cond: [{ $eq: ['$$item.emoji', emoji] }, { emoji, users: nextUsers }, '$$item'] }
    }
  };
  const reactions = {
    $cond: [
      { $in: [emoji, { $ifNull: ['$reactions.emoji', []] }] },
      { $filter: { input: updated, as: 'entry', cond: { $gt: [{ $size: '$$entry.users' }, 0] } } },
      { $concatArrays: [{ $ifNull: ['$reactions', []] }, { $literal: [{ emoji, users: [username] }] }] }
    ]
  };
  const doc = await Message.findOneAndUpdate(
    legacyAwareSelector(room, messageId),
    [{ $set: { reactions } }],
    { new: true }
  ).select('reactions -_id').lean();
  return doc?.reactions ?? null;
}

async function recentMessages(filter) {
  const docs = await Message.find(filter).sort({ createdAt: -1, _id: -1 }).limit(HISTORY_SIZE).lean();
  return docs.reverse().map(doc => ({
    id: doc.mid || doc._id.toString(),
    room: doc.room,
    username: doc.username,
    text: doc.text,
    createdAt: doc.createdAt.toISOString(),
    reactions: doc.reactions || []
  }));
}

export async function loadHistory(room) {
  if (useMongo()) return recentMessages({ room });
  return (messageStore.get(room) || []).slice(-HISTORY_SIZE).map(msg => ({
    ...msg,
    reactions: msg.reactions || []
  }));
}

export async function loadCatchUp(room, since) {
  if (useMongo()) {
    const filter = { room, username: { $ne: 'system' }, createdAt: { $gt: since } };
    // Count contributors at the database, avoiding a potentially unbounded
    // array of distinct usernames on the server.
    const [messages, [counts]] = await Promise.all([
      recentMessages(filter),
      Message.aggregate([
        { $match: filter },
        { $group: { _id: '$username', count: { $sum: 1 } } },
        { $group: { _id: null, totalCount: { $sum: '$count' }, peopleCount: { $sum: 1 } } }
      ])
    ]);
    return {
      messages,
      totalCount: counts?.totalCount || 0,
      peopleCount: counts?.peopleCount || 0,
      partial: false
    };
  }
  const chat = (messageStore.get(room) || []).filter(msg =>
    msg.username !== 'system' && new Date(msg.createdAt) > since
  );
  return {
    messages: chat.slice(-HISTORY_SIZE),
    totalCount: chat.length,
    peopleCount: new Set(chat.map(msg => msg.username)).size,
    partial: historyEvictedRooms.has(room)
  };
}
