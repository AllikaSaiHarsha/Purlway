// Only memory-only servers keep local room records. Durable membership is
// checked against MongoDB so cached data can never grant access after removal.
import bcrypt from 'bcryptjs';
import { Room } from './models/Room.js';
import { Message } from './models/Message.js';
import { useMongo } from './db.js';
import { dummyCompare } from './auth.js';

export const DEFAULT_ROOM = 'general';

// name -> { passwordHash, createdBy, members: Set<string> }
const roomStore = new Map();

// "My Room!" -> "my-room". Keeps room names URL/socket friendly.
export function normalizeRoomName(raw) {
  return (raw || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 30);
}

export async function listRoomsFor(username) {
  const rooms = [];
  if (useMongo()) {
    const docs = await Room.find({ members: username }).select('name passwordHash createdBy -_id').lean();
    for (const doc of docs) {
      if (doc.name !== DEFAULT_ROOM) {
        rooms.push({ name: doc.name, locked: !!doc.passwordHash, admin: doc.createdBy === username });
      }
    }
  } else {
    for (const [name, room] of roomStore) {
      if (room.members.has(username)) {
        rooms.push({ name, locked: !!room.passwordHash, admin: room.createdBy === username });
      }
    }
  }
  rooms.sort((a, b) => a.name.localeCompare(b.name));
  return [{ name: DEFAULT_ROOM, locked: false, admin: false }, ...rooms];
}

export async function isMember(name, username) {
  if (!username) return false;
  if (name === DEFAULT_ROOM) return true;
  if (useMongo()) return !!(await Room.exists({ name, members: username }));
  return roomStore.get(name)?.members.has(username) ?? false;
}

export async function isAdmin(name, username) {
  if (!username || name === DEFAULT_ROOM) return false;
  if (useMongo()) return !!(await Room.exists({ name, createdBy: username }));
  return roomStore.get(name)?.createdBy === username;
}

export async function roomMembers(name) {
  const room = useMongo()
    ? await Room.findOne({ name }).select('members createdBy -_id').lean()
    : roomStore.get(name);
  return { members: [...(room?.members || [])], createdBy: room?.createdBy || '' };
}

function missingRoom() {
  return Object.assign(new Error('Room not found.'), { status: 404 });
}

export async function addMember(name, username) {
  if (useMongo()) {
    const result = await Room.updateOne({ name }, { $addToSet: { members: username } });
    if (!result.matchedCount) throw missingRoom();
    return;
  }
  const room = roomStore.get(name);
  if (!room) throw missingRoom();
  room.members.add(username);
}

// Keep the creator in the roster even if called outside the REST routes.
export async function removeMember(name, username) {
  if (useMongo()) {
    const result = await Room.updateOne(
      { name, createdBy: { $ne: username } },
      { $pull: { members: username } }
    );
    if (!result.matchedCount) throw missingRoom();
    return;
  }
  const room = roomStore.get(name);
  if (!room || room.createdBy === username) throw missingRoom();
  room.members.delete(username);
}

export async function createRoom(rawName, password, creator) {
  const name = normalizeRoomName(rawName);
  if (name.length < 2) {
    return { error: 'Room names need at least 2 letters or numbers.', status: 400 };
  }
  if (name === DEFAULT_ROOM) {
    return { error: '#general already exists — just join it.', status: 400 };
  }
  if (typeof password !== 'string' || password.length < 4) {
    return { error: 'Room passwords need at least 4 characters.', status: 400 };
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return { error: 'Room passwords must be at most 72 bytes.', status: 400 };
  }
  const taken = { error: `#${name} already exists — try joining it instead.`, status: 409 };
  const mongo = useMongo();
  // A pre-membership room with history already belongs to its participants.
  if (mongo ? await Room.exists({ name }) || await Message.exists({ room: name }) : roomStore.has(name)) {
    return taken;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  if (mongo) {
    try {
      await Room.create({ name, passwordHash, createdBy: creator, members: [creator] });
    } catch (err) {
      if (err.code === 11000) return taken;
      throw err;
    }
  } else {
    // Another creation may have completed while bcrypt ran.
    if (roomStore.has(name)) return taken;
    roomStore.set(name, { passwordHash, createdBy: creator, members: new Set([creator]) });
  }
  return { room: name };
}

// A room that predates memberships becomes an open room on first join.
// Always use the winning document, including its actual password policy.
async function joinDetails(name, username) {
  if (!useMongo()) return roomStore.get(name);
  const room = await Room.findOne({ name }).select('passwordHash').lean();
  if (room || !(await Message.exists({ room: name }))) return room;
  return Room.findOneAndUpdate(
    { name },
    { $setOnInsert: { name, passwordHash: null, createdBy: username, members: [username] } },
    { upsert: true, new: true }
  ).select('passwordHash').lean();
}

export async function joinRoom(rawName, password, username) {
  const name = normalizeRoomName(rawName);
  if (!name) return { error: 'Enter a room name.', status: 400 };
  if (await isMember(name, username)) return { room: name };

  const room = await joinDetails(name, username);
  if (!room) {
    await dummyCompare(password);
    return { error: `No room named #${name} — check the spelling, or create it.`, status: 404 };
  }
  if (room.passwordHash) {
    const safePassword = typeof password === 'string' ? password : '';
    const ok = await bcrypt.compare(safePassword, room.passwordHash);
    if (!ok || Buffer.byteLength(safePassword, 'utf8') > 72) {
      return { error: `Wrong password for #${name}.`, status: 401 };
    }
  }
  await addMember(name, username);
  return { room: name };
}
