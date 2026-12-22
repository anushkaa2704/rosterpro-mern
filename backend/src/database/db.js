import { DatabaseSync } from 'node:sqlite';
import mysql from 'mysql2/promise';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure local data directory exists for SQLite fallback & backups
const dbDir = path.resolve(__dirname, '../../data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = path.resolve(__dirname, '../../', config.databasePath);

// Initialize SQLite instance
export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

// MySQL Connection State
let mysqlPool = null;
let activeEngine = 'sqlite';

/**
 * Attempt MySQL connection pool initialization
 */
async function setupMySQLPool() {
  if (config.dbClient === 'mysql') {
    try {
      const pool = mysql.createPool(config.mysql);
      const conn = await pool.getConnection();
      await conn.query('SELECT 1');
      conn.release();

      mysqlPool = pool;
      activeEngine = 'mysql';
      console.log(`[Database] 🚀 MySQL 8 pool connected to '${config.mysql.database}' at ${config.mysql.host}:${config.mysql.port}`);
    } catch (err) {
      activeEngine = 'sqlite';
      console.warn(`[Database Notice] MySQL connection failed at ${config.mysql.host}:${config.mysql.port} (${err.code || err.message}). Using SQLite fallback at ${dbPath}.`);
    }
  } else {
    activeEngine = 'sqlite';
    console.log(`[Database] SQLite active at ${dbPath}`);
  }
}

// Kick off connection check
await setupMySQLPool();

/**
 * Returns currently active database engine ('mysql' | 'sqlite')
 */
export function getActiveEngine() {
  return activeEngine;
}

export function isUsingMySQL() {
  return activeEngine === 'mysql';
}

/**
 * SQLite Column Migrations (Legacy compatibility)
 */
function runSQLiteMigrations() {
  try {
    const userTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get();
    if (userTable) {
      const userCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
      if (!userCols.includes('employee_id')) {
        db.exec('ALTER TABLE users ADD COLUMN employee_id TEXT;');
        db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_employee_id ON users(employee_id);');
      }
      if (!userCols.includes('avatar_url')) db.exec('ALTER TABLE users ADD COLUMN avatar_url TEXT;');
      if (!userCols.includes('designation')) db.exec("ALTER TABLE users ADD COLUMN designation TEXT DEFAULT 'Customer Experience Specialist';");
      if (!userCols.includes('department')) db.exec("ALTER TABLE users ADD COLUMN department TEXT DEFAULT 'Operations';");
      if (!userCols.includes('employment_type')) db.exec("ALTER TABLE users ADD COLUMN employment_type TEXT DEFAULT 'FULL_TIME';");
      if (!userCols.includes('status')) db.exec("ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'ACTIVE';");
      if (!userCols.includes('joining_date')) db.exec("ALTER TABLE users ADD COLUMN joining_date DATE;");
      if (!userCols.includes('work_location')) db.exec("ALTER TABLE users ADD COLUMN work_location TEXT DEFAULT 'Headquarters / Hybrid';");
      if (!userCols.includes('admin_notes')) db.exec('ALTER TABLE users ADD COLUMN admin_notes TEXT;');
      if (!userCols.includes('activation_token')) db.exec('ALTER TABLE users ADD COLUMN activation_token TEXT;');
      if (!userCols.includes('activation_expires_at')) db.exec('ALTER TABLE users ADD COLUMN activation_expires_at DATETIME;');
      if (!userCols.includes('password_reset_token')) db.exec('ALTER TABLE users ADD COLUMN password_reset_token TEXT;');
      if (!userCols.includes('password_reset_expires_at')) db.exec('ALTER TABLE users ADD COLUMN password_reset_expires_at DATETIME;');
    }

    const processTable = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='processes'").get();
    if (processTable) {
      const pCols = db.prepare('PRAGMA table_info(processes)').all().map(c => c.name);
      if (!pCols.includes('created_at')) {
        db.exec('ALTER TABLE processes ADD COLUMN created_at DATETIME;');
        db.exec("UPDATE processes SET created_at = datetime('now') WHERE created_at IS NULL;");
      }
    }

    // Auto-attach all standard processes to all brands if missing
    try {
      db.exec(`
        INSERT OR IGNORE INTO brand_processes (brand_id, process_id, status, min_staffing, target_staffing)
        SELECT b.id, p.id, 'ACTIVE', 1, 1
        FROM brands b
        CROSS JOIN processes p
        WHERE NOT EXISTS (
          SELECT 1 FROM brand_processes bp WHERE bp.brand_id = b.id AND bp.process_id = p.id
        );
      `);
    } catch (bpErr) {
      // ignore
    }

    // Seed standard public holidays for Nov, Dec, Jan
    try {
      const holidaysToSeed = [
        ['Kannada Rajyotsava / State Observance', '2026-11-01', 1, 'Gazetted public holiday'],
        ['Diwali / Deepavali (Festival of Lights)', '2026-11-08', 1, 'National gazetted public holiday celebration'],
        ['Govardhan Puja / Bhai Dooj', '2026-11-10', 1, 'Post-Diwali observance holiday'],
        ['Guru Nanak Jayanti', '2026-11-24', 1, 'Public observance holiday'],
        ['Constitution Day (Samvidhan Divas)', '2026-11-26', 1, 'Corporate observed public holiday'],
        ['Christmas Day', '2026-12-25', 1, 'Gazetted Christmas Day public holiday'],
        ["New Year's Eve Observance", '2026-12-31', 1, 'Corporate annual closing and year-end observance'],
        ["New Year's Day", '2027-01-01', 1, 'Official New Year gazetted public holiday'],
        ['Makar Sankranti / Pongal', '2027-01-14', 1, 'National harvest festival holiday'],
        ['Republic Day', '2027-01-26', 1, 'National Day of the Republic of India'],
        ["New Year's Day (2026)", '2026-01-01', 1, 'Official New Year gazetted public holiday'],
        ['Makar Sankranti / Pongal (2026)', '2026-01-14', 1, 'National harvest festival holiday'],
        ['Republic Day (2026)', '2026-01-26', 1, 'National Day of the Republic of India']
      ];

      for (const [name, date, isClosed, desc] of holidaysToSeed) {
        db.exec(`
          INSERT INTO calendar_holidays (name, holiday_date, is_closed, description)
          SELECT '${name.replace(/'/g, "''")}', '${date}', ${isClosed}, '${desc.replace(/'/g, "''")}'
          WHERE NOT EXISTS (
            SELECT 1 FROM calendar_holidays WHERE holiday_date = '${date}'
          );
        `);
      }
    } catch (hErr) {
      // ignore
    }
  } catch (err) {
    console.warn('[SQLite Migration Notice]', err.message);
  }
}

/**
 * Initialize Database Schema from schema files
 */
export async function initSchema() {
  if (activeEngine === 'mysql' && mysqlPool) {
    try {
      const schemaPath = path.resolve(__dirname, 'schema.mysql.sql');
      if (fs.existsSync(schemaPath)) {
        const schemaSql = fs.readFileSync(schemaPath, 'utf8');
        await mysqlPool.query(schemaSql);
        console.log(`[Database] MySQL 8 schema verified in '${config.mysql.database}'.`);
      }
    } catch (err) {
      console.warn('[MySQL Schema Notice]', err.message);
    }
  } else {
    runSQLiteMigrations();
    const schemaPath = path.resolve(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schemaSql);
    runSQLiteMigrations();
    console.log('[Database] SQLite relational schema verified and ready at', dbPath);
  }
}

/**
 * Unified Synchronous Query Interface
 * Uses high-performance SQLite engine with WAL mode for all application operations.
 * Normalizes return structures (insertId/lastInsertRowid, affectedRows/changes).
 */
function cleanSqlParams(params) {
  if (!params) return [];
  const arr = Array.isArray(params) ? params : [params];
  return arr.map(v => (v === undefined ? null : v));
}

export const query = {
  all: (sql, params = []) => {
    const stmt = db.prepare(sql);
    return stmt.all(...cleanSqlParams(params));
  },

  get: (sql, params = []) => {
    const stmt = db.prepare(sql);
    return stmt.get(...cleanSqlParams(params)) || null;
  },

  run: (sql, params = []) => {
    const stmt = db.prepare(sql);
    const res = stmt.run(...cleanSqlParams(params));
    const rowId = typeof res.lastInsertRowid === 'bigint' ? Number(res.lastInsertRowid) : res.lastInsertRowid;
    return {
      insertId: rowId,
      lastInsertRowid: rowId,
      affectedRows: res.changes,
      changes: res.changes
    };
  },

  exec: (sql) => {
    return db.exec(sql);
  },

  transaction: (callback) => {
    db.exec('BEGIN IMMEDIATE;');
    try {
      const result = callback();
      db.exec('COMMIT;');
      return result;
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }
};
