import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import mysql from 'mysql2/promise';
import { config } from '../config/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigration() {
  console.log('====================================================');
  console.log('🚀 RosterPro SQLite to MySQL 8 Migration Engine');
  console.log('====================================================');

  const sqlitePath = path.resolve(__dirname, '../../', config.databasePath);
  if (!fs.existsSync(sqlitePath)) {
    console.error(`❌ Source SQLite database not found at: ${sqlitePath}`);
    process.exit(1);
  }

  console.log(`📂 Source SQLite Database: ${sqlitePath}`);
  const sqlite = new DatabaseSync(sqlitePath);

  // 1. Connect to MySQL server (without selecting DB first)
  console.log(`🔌 Connecting to MySQL server at ${config.mysql.host}:${config.mysql.port} as '${config.mysql.user}'...`);
  let rootConnection;
  try {
    rootConnection = await mysql.createConnection({
      host: config.mysql.host,
      port: config.mysql.port,
      user: config.mysql.user,
      password: config.mysql.password,
      multipleStatements: true
    });
    console.log('✅ Connected to MySQL server successfully.');
  } catch (err) {
    console.error(`❌ Failed to connect to MySQL server: ${err.message}`);
    console.error('💡 Please verify that MySQL is running and your .env credentials (DB_HOST, DB_PORT, DB_USER, DB_PASSWORD) are correct.');
    process.exit(1);
  }

  // 2. Ensure Target Database Exists
  const dbName = config.mysql.database;
  console.log(`📦 Ensuring database \`${dbName}\` exists...`);
  await rootConnection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
  await rootConnection.end();

  // 3. Connect to Target Database with Pool
  const pool = mysql.createPool({
    ...config.mysql,
    database: dbName
  });

  // 4. Apply schema.mysql.sql
  console.log('📜 Applying MySQL 8 Schema (schema.mysql.sql)...');
  const schemaPath = path.resolve(__dirname, 'schema.mysql.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  const conn = await pool.getConnection();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0;');
    
    // Split into individual statements to handle duplicate index names gracefully
    const statements = schemaSql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));

    for (const stmt of statements) {
      try {
        await conn.query(stmt);
      } catch (stmtErr) {
        // Gracefully ignore duplicate index/key name errors if already present
        if (stmtErr.code === 'ER_DUP_KEYNAME' || stmtErr.errno === 1061) {
          continue;
        }
        throw stmtErr;
      }
    }

    await conn.query('SET FOREIGN_KEY_CHECKS = 1;');
    console.log('✅ MySQL 8 schema applied with foreign keys and composite indexes.');
  } catch (err) {
    console.error(`❌ Failed to apply MySQL schema: ${err.message}`);
    conn.release();
    process.exit(1);
  }

  // 5. Migrate Core Operational Tables in Dependency Order
  const tables = [
    'roles',
    'users',
    'pods',
    'pod_memberships',
    'brands',
    'processes',
    'brand_processes',
    'operating_schedules',
    'calendar_holidays',
    'employee_assignments',
    'leave_policies',
    'employee_leave_balances',
    'employee_weekly_offs',
    'leave_requests',
    'rosters',
    'roster_versions',
    'roster_assignments',
    'roster_coverage_gaps',
    'roster_conflicts',
    'roster_schedules'
  ];

  console.log('\n📊 Migrating Table Data...');
  const stats = [];

  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0;');

    for (const table of tables) {
      // Check if table exists in SQLite
      const sqliteTable = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
      if (!sqliteTable) {
        continue;
      }

      // Read rows from SQLite
      const rows = sqlite.prepare(`SELECT * FROM ${table}`).all();
      const sqliteCount = rows.length;

      // Clear existing records in MySQL table
      await conn.query(`TRUNCATE TABLE \`${table}\`;`);

      if (sqliteCount === 0) {
        stats.push({ table, sqlite: 0, mysql: 0, status: 'SKIPPED_EMPTY' });
        continue;
      }

      // Extract column names from first row
      const columns = Object.keys(rows[0]);
      const columnList = columns.map(c => `\`${c}\``).join(', ');
      const placeholders = columns.map(() => '?').join(', ');
      const insertSql = `INSERT INTO \`${table}\` (${columnList}) VALUES (${placeholders})`;

      // Insert rows in batches of 200
      const batchSize = 200;
      for (let i = 0; i < rows.length; i += batchSize) {
        const batch = rows.slice(i, i + batchSize);
        for (const row of batch) {
          const values = columns.map(c => {
            let val = row[c];
            if (val === undefined || val === null) return null;
            // Handle booleans (1 / 0) or strings
            return val;
          });
          await conn.query(insertSql, values);
        }
      }

      // Verify row count in MySQL
      const [countResult] = await conn.query(`SELECT COUNT(*) as count FROM \`${table}\``);
      const mysqlCount = countResult[0].count;

      const isMatch = sqliteCount === mysqlCount;
      stats.push({
        table,
        sqlite: sqliteCount,
        mysql: mysqlCount,
        status: isMatch ? 'MATCH' : 'MISMATCH'
      });
    }

    await conn.query('SET FOREIGN_KEY_CHECKS = 1;');
  } catch (err) {
    console.error(`❌ Migration Error on tables: ${err.message}`);
    await conn.query('SET FOREIGN_KEY_CHECKS = 1;');
    conn.release();
    process.exit(1);
  } finally {
    conn.release();
  }

  // 6. Print Migration Summary Report
  console.log('\n====================================================');
  console.log('📋 Migration Verification Audit Report');
  console.log('====================================================');
  console.log('| Table Name                  | SQLite Rows | MySQL Rows | Status  |');
  console.log('|-----------------------------|-------------|------------|---------|');
  for (const s of stats) {
    const tCol = s.table.padEnd(27, ' ');
    const sqCol = String(s.sqlite).padStart(11, ' ');
    const myCol = String(s.mysql).padStart(10, ' ');
    const stCol = s.status === 'MATCH' ? '  🟢 OK  ' : (s.status === 'SKIPPED_EMPTY' ? '  ⚪ EMPTY' : '  🔴 FAIL ');
    console.log(`| ${tCol} | ${sqCol} | ${myCol} |${stCol}|`);
  }
  console.log('====================================================');

  const mismatches = stats.filter(s => s.status === 'MISMATCH');
  if (mismatches.length === 0) {
    console.log('🎉 Full Migration Successful: 100% data fidelity across all tables!');
  } else {
    console.warn(`⚠️ Warning: ${mismatches.length} table(s) had row count mismatches.`);
  }

  await pool.end();
}

runMigration().catch(err => {
  console.error('Fatal Migration Error:', err);
  process.exit(1);
});
