import mongoose from 'mongoose';

export function isDbReady() {
  return mongoose.connection.readyState === 1;
}

// Distinguish intentional in-memory mode from a configured database outage.
// Volatile writes are acceptable in the former, but must not masquerade as
// durable success in the latter.
export function isDbConfigured() {
  return Boolean(process.env.MONGO_URI?.trim());
}

// The only way to use volatile storage is to omit MONGO_URI.
export function useMongo() {
  if (!isDbConfigured()) return false;
  if (!isDbReady()) {
    throw Object.assign(new Error('Storage is temporarily unavailable. Please try again.'), { status: 503 });
  }
  return true;
}

export async function connectDb(uri, retryDelay = 1000) {
  if (!uri?.trim()) {
    console.log('[db] MONGO_URI not set - using in-memory storage');
    return false;
  }
  try {
    await mongoose.connect(uri.trim(), { serverSelectionTimeoutMS: 5000 });
    console.log('[db] MongoDB connected');
    return true;
  } catch {
    // Mongoose reconnects after a dropped connection, but not after an
    // initial connection failure. Keep readiness down until it succeeds.
    console.warn('[db] MongoDB unavailable. Retrying in %d seconds.', retryDelay / 1000);
    setTimeout(() => connectDb(uri, Math.min(30000, retryDelay * 2)), retryDelay).unref();
    return false;
  }
}
