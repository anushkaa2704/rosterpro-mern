/**
 * Retired SQLite Database Module
 * --------------------------------
 * RosterPro now runs exclusively on MongoDB Atlas via Mongoose (`src/config/mongodb.js`).
 * This stub is retained temporarily only so any legacy CLI script importing it gets a clear error.
 */
import { connectDB, isMongoConnected, getMongoStatus } from '../config/mongodb.js';

export { connectDB, isMongoConnected, getMongoStatus };

export function initSchema() {
  // No-op: Mongoose schemas & indexes manage MongoDB collections directly.
}

export const db = null;

export const query = new Proxy(
  {},
  {
    get(_target, prop) {
      return () => {
        throw new Error(
          `SQLite has been retired (attempted query.${String(prop)}). Use Mongoose models from src/models/index.js.`
        );
      };
    }
  }
);
