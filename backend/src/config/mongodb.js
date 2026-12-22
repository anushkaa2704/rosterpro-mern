import mongoose from 'mongoose';
import { config } from './index.js';

const PLACEHOLDER_PATTERNS = ['<user>', '<pass>', '<username>', '<password>', '<cluster>'];

const READY_STATE_LABELS = {
  0: 'DISCONNECTED',
  1: 'CONNECTED',
  2: 'CONNECTING',
  3: 'DISCONNECTING'
};

function isPlaceholderUri(uri) {
  if (!uri || !uri.trim()) return true;
  const lower = uri.toLowerCase();
  return PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern));
}

export async function connectDB() {
  const uri = config.mongodbUri;

  if (isPlaceholderUri(uri)) {
    console.warn(
      '[MongoDB] MONGODB_URI is missing or still a placeholder in backend/.env. ' +
      'Add your MongoDB Atlas connection string to enable Phase 1 MongoDB auth endpoints.'
    );
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  await mongoose.connect(uri);
  const { host, name } = mongoose.connection;
  console.log(`[MongoDB] Connected to database '${name}' at ${host}`);
  return true;
}

export function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}

export function getMongoStatus() {
  return READY_STATE_LABELS[mongoose.connection.readyState] || 'DISCONNECTED';
}
