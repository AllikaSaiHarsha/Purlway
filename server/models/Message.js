import mongoose from 'mongoose';

// Persisted message history. See messages.js for reads and writes.
const messageSchema = new mongoose.Schema({
  // App-generated id: keeps ids stable between live broadcasts and Mongo
  // history (reactions/jumps key off it). Falls back to _id for old docs.
  mid: { type: String, index: true },
  room: { type: String, required: true },
  username: { type: String, required: true },
  text: { type: String, required: true, maxlength: 1000 },
  createdAt: { type: Date, default: Date.now },
  // [{ emoji, users: [username] }] — toggled via socket events; with MongoDB
  // configured this array is the source of truth.
  reactions: { type: [{ _id: false, emoji: String, users: [String] }], default: [] }
});

// History and activity both filter by room and sort/range by createdAt:
// include _id to keep the history window stable for identical timestamps.
messageSchema.index({ room: 1, createdAt: 1, _id: 1 });

export const Message = mongoose.model('Message', messageSchema);
