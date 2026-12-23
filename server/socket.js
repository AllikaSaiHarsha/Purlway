import { randomUUID } from 'node:crypto';
import { isMember, normalizeRoomName } from './rooms.js';
import { useMongo } from './db.js';
import { loadHistory, persistMessage, toggleReaction } from './messages.js';

// Existing imports of the history helpers continue to work.
export { messageStore, activityStore, historyEvictedRooms, loadHistory, loadCatchUp } from './messages.js';

const ALLOWED_REACTIONS = ['👍', '👎', '😄', '🎉', '😕', '❤️', '🚀', '👀'];

// Joins and sends are limited across a user's tabs. Typing and reactions
// have their own per-connection budget.
const JOIN_BURST = 5;
const JOIN_REFILL_PER_SEC = 0.2; // ≈ one join attempt every 5s sustained
const MESSAGE_BURST = 20;
const MESSAGE_REFILL_PER_SEC = 1;
const CHATTER_BURST = 30;
const CHATTER_REFILL_PER_SEC = 2;

function tokenBucket(burst, refillPerSec) {
  let tokens = burst;
  let last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(burst, tokens + ((now - last) / 1000) * refillPerSec);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

function roomFor(payload) {
  // Never redirect a malformed private message into the public room.
  if (typeof payload?.room !== 'string') return null;
  return normalizeRoomName(payload.room) || null;
}

function safeHandler(handler) {
  return async (...args) => {
    try {
      await handler(...args);
    } catch (err) {
      console.warn('[socket] handler error:', err?.name);
    }
  };
}

export function setupSocket(io) {
  const active = new Set();
  const roomUsers = room => {
    const names = new Set();
    for (const peer of active) {
      if (peer.data.room === room) names.add(peer.data.username);
    }
    return [...names];
  };

  function unsubscribe(socket) {
    const { username, room } = socket.data;
    if (!room) return;
    socket.data.room = null;
    if (!socket.disconnected) socket.leave(room);
    const remaining = roomUsers(room);
    if (!remaining.includes(username)) {
      io.to(room).emit('user_typing', { username, isTyping: false });
      io.to(room).emit('user_left', { username });
    }
    io.to(room).emit('room_users', remaining);
  }

  // A removal must cancel an in-flight membership lookup or history read too.
  function evictFromRoom(room, username, reason = 'removed') {
    for (const peer of active) {
      if (peer.data.username !== username || peer.data.requestedRoom !== room) continue;
      peer.data.joinRevision++;
      peer.data.requestedRoom = null;
      unsubscribe(peer);
      peer.emit('removed_from_room', { room, reason });
    }
  }

  // Per-user buckets live for the life of the process (usernames come from
  // verified JWTs, so the key space is the real user list).
  const joinBuckets = new Map();
  const messageBuckets = new Map();
  const bucketFor = (map, key, burst, refillPerSec) => {
    let bucket = map.get(key);
    if (!bucket) {
      bucket = tokenBucket(burst, refillPerSec);
      map.set(key, bucket);
    }
    return bucket;
  };

  io.on('connection', (socket) => {
    const chatter = tokenBucket(CHATTER_BURST, CHATTER_REFILL_PER_SEC);
    const { username, expiresAt } = socket.data;
    socket.data.joinRevision = 0;
    active.add(socket);

    // The handshake verifies the JWT. Keep the same expiration boundary on
    // a long-running socket even when it sits idle in a private room.
    let expiryTimer;
    if (Number.isFinite(expiresAt)) {
      expiryTimer = setTimeout(() => {
        socket.emit('session_expired');
        socket.disconnect(true);
      }, Math.max(0, expiresAt - Date.now()));
      expiryTimer.unref();
    }
    const live = () => active.has(socket) && (!expiresAt || Date.now() < expiresAt);

    socket.on('join_room', safeHandler(async payload => {
      const room = roomFor(payload);
      if (!room || !username || !live()) return;
      const revision = ++socket.data.joinRevision;
      const current = () => live() && socket.data.joinRevision === revision;
      // Stop all deliveries from the old room before awaiting any new work.
      if (socket.data.room !== room) unsubscribe(socket);
      socket.data.requestedRoom = room;

      if (!bucketFor(joinBuckets, username, JOIN_BURST, JOIN_REFILL_PER_SEC)()) {
        socket.emit('join_rate_limited', { room, retryAfter: 5 });
        return;
      }

      // Only an explicit REST join may establish membership. Reopening a
      // stale tab must never re-add someone who has just left a room.
      let authorized;
      try {
        useMongo(); // #general needs no membership query, but it still needs storage.
        authorized = await isMember(room, username);
      } catch {
        if (current()) {
          unsubscribe(socket);
          socket.emit('join_error', { room });
        }
        return;
      }
      if (!current()) return;
      if (!authorized) {
        unsubscribe(socket);
        socket.data.requestedRoom = null;
        socket.emit('join_denied', { room });
        return;
      }

      const firstTab = !roomUsers(room).includes(username);
      socket.join(room);
      socket.data.room = room;
      socket.emit('room_joined', { room });
      if (firstTab) socket.to(room).emit('user_joined', { username });
      io.to(room).emit('room_users', roomUsers(room));

      try {
        const history = await loadHistory(room);
        if (current()) socket.emit('message_history', history);
      } catch {
        if (current()) socket.emit('history_error', { room });
      }
    }));

    // Navigation changes presence without changing membership.
    socket.on('leave_room', safeHandler(payload => {
      const room = roomFor(payload);
      if (!room || room !== socket.data.requestedRoom) return;
      socket.data.joinRevision++;
      socket.data.requestedRoom = null;
      unsubscribe(socket);
    }));

    socket.on('send_message', safeHandler(async (payload, ack) => {
      const room = roomFor(payload);
      const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
      const fail = message => {
        if (typeof ack === 'function') ack({ ok: false, message });
        else socket.emit('message_error', { room, text: text.slice(0, 1000), message });
      };
      if (!live() || !room || !text) return fail('Choose a room and enter a message.');
      if (text.length > 1000) return fail('Messages can have up to 1,000 characters.');
      if (!bucketFor(messageBuckets, username, MESSAGE_BURST, MESSAGE_REFILL_PER_SEC)()) {
        return fail('You are sending messages too quickly. Wait a moment and try again.');
      }

      const revision = socket.data.joinRevision;
      let msg;
      try {
        if (!(await isMember(room, username))) {
          return fail('You no longer have access to this room.');
        }
        if (!live() || revision !== socket.data.joinRevision) {
          return fail('You left the room before the message was sent.');
        }
        msg = { id: randomUUID(), room, username, text, createdAt: new Date().toISOString() };
        await persistMessage(msg);
      } catch {
        return fail('The server could not save your message. Please try again.');
      }

      io.to(room).emit('receive_message', msg);
      if (typeof ack === 'function') ack({ ok: true, id: msg.id });
    }));

    let typingRevision = 0;
    socket.on('typing', safeHandler(async payload => {
      const room = roomFor(payload);
      if (!room || !live() || typeof payload.isTyping !== 'boolean' || !chatter()) return;
      const join = socket.data.joinRevision;
      const latest = ++typingRevision;
      if (!(await isMember(room, username))) return;
      if (live() && join === socket.data.joinRevision && latest === typingRevision) {
        socket.to(room).emit('user_typing', { username, isTyping: payload.isTyping });
      }
    }));

    socket.on('toggle_reaction', safeHandler(async payload => {
      const room = roomFor(payload);
      if (!room || !live()) return;
      const { messageId, emoji } = payload;
      if (!ALLOWED_REACTIONS.includes(emoji) || typeof messageId !== 'string' ||
          !messageId.length || messageId.length > 64) return;
      const fail = message => socket.emit('reaction_error', { room, message });
      if (!chatter()) return fail('Wait a moment before reacting again.');
      const revision = socket.data.joinRevision;
      try {
        if (!(await isMember(room, username))) return fail('You no longer have access to this room.');
        if (!live() || revision !== socket.data.joinRevision) return;
        const reactions = await toggleReaction(room, messageId, emoji, username);
        if (!reactions) return fail('This message is no longer available.');
        io.to(room).emit('message_reaction', { messageId, reactions });
      } catch {
        fail('The server could not save your reaction. Please try again.');
      }
    }));

    socket.on('disconnect', () => {
      clearTimeout(expiryTimer);
      active.delete(socket);
      unsubscribe(socket);
    });
  });

  return evictFromRoom;
}
