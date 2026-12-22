import { db, query } from './db.js';

console.log('[System Reset] Starting complete system and database reset...');

try {
  db.exec('PRAGMA foreign_keys = OFF;');

  // 1. Wipe all roster assignments and generated data
  db.exec(`
    DELETE FROM roster_assignments;
    DELETE FROM roster_coverage_gaps;
    DELETE FROM roster_conflicts;
    DELETE FROM roster_publication_history;
    DELETE FROM roster_generation_runs;
    DELETE FROM roster_versions;
    DELETE FROM rosters;
    DELETE FROM roster_schedules;
    DELETE FROM roster_change_requests;
  `);
  console.log('[System Reset] Cleared all roster versions, shifts, schedules, and conflicts.');

  // 2. Wipe workforce assignments & availability
  db.exec(`
    DELETE FROM employee_assignments;
    DELETE FROM leave_requests;
    DELETE FROM employee_leave_balances;
    DELETE FROM employee_weekly_offs;
    DELETE FROM compoff_earnings;
    DELETE FROM compoff_usages;
    DELETE FROM availability_records;
    DELETE FROM availability_restrictions;
  `);
  console.log('[System Reset] Cleared all employee brand assignments, leaves, and availability records.');

  // 3. Wipe brands and brand processes
  db.exec(`
    DELETE FROM brand_processes;
    DELETE FROM calendar_date_overrides;
    DELETE FROM brands;
  `);
  console.log('[System Reset] Cleared all client brands and brand processes.');

  // 4. Wipe pod memberships
  db.exec(`DELETE FROM pod_memberships;`);

  // 5. Delete all non-admin users (preserve Super Admin role_id = 1)
  db.exec(`DELETE FROM users WHERE role_id != 1;`);
  console.log('[System Reset] Removed all demo employees and pod leads. Preserved Super Admin.');

  // 6. Reset operational pods to clean state
  db.exec(`
    UPDATE pods SET lead_id = NULL;
  `);

  db.exec('PRAGMA foreign_keys = ON;');

  console.log('[System Reset] Database reset completed successfully! System is clean and ready.');
} catch (error) {
  console.error('[System Reset Error]', error);
  process.exit(1);
}
