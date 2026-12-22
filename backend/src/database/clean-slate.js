import { db, query } from './db.js';
import bcrypt from 'bcryptjs';

export function resetToCleanSlate() {
  console.log('[Clean Slate] Initializing pristine clean state with 0 employees and 0 pod leads...');

  try { query.run('SET FOREIGN_KEY_CHECKS = 0;'); } catch (e) {
    try { db.exec('PRAGMA foreign_keys = OFF;'); } catch (e2) {}
  }

  // 1. Wipe rosters, versions, schedules, conflicts, gaps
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

  // 2. Wipe workforce assignments, leaves, compoffs, availability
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

  // 3. Wipe pod memberships
  db.exec(`DELETE FROM pod_memberships;`);

  // 4. Wipe all non-admin users (0 employees, 0 pod leads)
  db.exec(`DELETE FROM users WHERE role_id != 1;`);

  // 5. Ensure Super Admin Sarah Jenkins exists with both Admin123! / AdminPassword123!
  const adminHash = bcrypt.hashSync('Admin123!', 10);
  const existingAdmin = query.get("SELECT id FROM users WHERE LOWER(email) = 'admin@rosterpro.com'");
  if (existingAdmin) {
    query.run(`
      UPDATE users 
      SET name = 'Sarah Jenkins', password_hash = ?, role_id = 1, is_active = 1, status = 'ACTIVE'
      WHERE id = ?
    `, [adminHash, existingAdmin.id]);
  } else {
    query.run(`
      INSERT INTO users (name, email, password_hash, role_id, is_active, status)
      VALUES ('Sarah Jenkins', 'admin@rosterpro.com', ?, 1, 1, 'ACTIVE')
    `, [adminHash]);
  }

  // 6. Ensure Pods exist with lead_id = NULL
  const podsData = [
    { name: 'Pod Alpha - Omnichannel', code: 'POD-ALPHA', desc: 'Omnichannel customer experience support pod' },
    { name: 'Pod Beta - Apparel & Lifestyle', code: 'POD-BETA', desc: 'Specialized pod for apparel & lifestyle brands' },
    { name: 'Pod Gamma - Health & Wellness', code: 'POD-GAMMA', desc: 'Specialized pod for beauty, health & wellness brands' }
  ];

  for (const p of podsData) {
    const existingPod = query.get('SELECT id FROM pods WHERE code = ?', [p.code]);
    if (existingPod) {
      query.run('UPDATE pods SET name = ?, description = ?, lead_id = NULL WHERE id = ?', [p.name, p.desc, existingPod.id]);
    } else {
      query.run('INSERT INTO pods (name, code, description, lead_id) VALUES (?, ?, ?, NULL)', [p.name, p.code, p.desc]);
    }
  }

  // 7. Ensure Processes exist
  const processesData = [
    { name: 'Customer Support', code: 'CS', desc: 'Inbound tickets, live chat, and voice support' },
    { name: 'Abandoned Cart Conversion', code: 'ACC', desc: 'Pre-purchase assistance and cart recovery' },
    { name: 'Customer Retention', code: 'RETENTION', desc: 'Customer loyalty, churn mitigation, and re-orders' },
    { name: 'Non-Delivery Reports', code: 'NDR', desc: 'Logistics exception handling and delivery re-attempts' }
  ];

  const procMap = {};
  for (const pr of processesData) {
    let row = query.get('SELECT id FROM processes WHERE code = ?', [pr.code]);
    if (!row) {
      const res = query.run('INSERT INTO processes (name, code, description) VALUES (?, ?, ?)', [pr.name, pr.code, pr.desc]);
      row = { id: res.lastInsertRowid };
    }
    procMap[pr.code] = row.id;
  }

  // 8. Ensure Core D2C Brands exist
  const brandsData = [
    { name: 'GlowSkin Organics', code: 'GLOW', cal: 'CUSTOM_SCHEDULE', type: 'SHARED', sla: 99.0 },
    { name: 'AuraStyle Fashion', code: 'AURA', cal: '365_DAYS', type: 'DEDICATED', sla: 100 },
    { name: 'UrbanKicks D2C', code: 'URBAN', cal: 'MON_SAT', type: 'DEDICATED', sla: 99.5 },
    { name: 'NovaWear D2C', code: 'NOVA', cal: 'CUSTOM_SCHEDULE', type: 'SHARED', sla: 98.5 },
    { name: 'ApexGear Athletics', code: 'APEX', cal: 'MON_SAT', type: 'DEDICATED', sla: 99.0 },
    { name: 'PureVeda Wellness', code: 'VEDA', cal: '365_DAYS', type: 'DEDICATED', sla: 100 }
  ];

  for (const b of brandsData) {
    let brandRow = query.get('SELECT id FROM brands WHERE code = ?', [b.code]);
    if (!brandRow) {
      const res = query.run(`
        INSERT INTO brands (name, code, operating_calendar, allocation_type, sla_target, description, status)
        VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')
      `, [b.name, b.code, b.cal, b.type, b.sla, `${b.name} operating under ${b.cal} calendar SLA`]);
      brandRow = { id: res.lastInsertRowid };
    } else {
      query.run(`
        UPDATE brands 
        SET name = ?, operating_calendar = ?, allocation_type = ?, sla_target = ?, status = 'ACTIVE'
        WHERE id = ?
      `, [b.name, b.cal, b.type, b.sla, brandRow.id]);
    }

    // Attach all 4 processes to each brand in brand_processes
    for (const prCode in procMap) {
      const procId = procMap[prCode];
      const existing = query.get('SELECT id FROM brand_processes WHERE brand_id = ? AND process_id = ?', [brandRow.id, procId]);
      if (!existing) {
        query.run(`
          INSERT INTO brand_processes (brand_id, process_id, status, min_staffing, target_staffing)
          VALUES (?, ?, 'ACTIVE', 1, 1)
        `, [brandRow.id, procId]);
      }
    }
  }

  try { query.run('SET FOREIGN_KEY_CHECKS = 1;'); } catch (e) {
    try { db.exec('PRAGMA foreign_keys = ON;'); } catch (e2) {}
  }

  console.log('[Clean Slate] Completed! 0 Employees, 0 Pod Leads. Super Admin Sarah Jenkins ready.');
}

// Allow direct CLI invocation: node clean-slate.js
if (process.argv[1]?.endsWith('clean-slate.js')) {
  resetToCleanSlate();
  const userCount = query.get('SELECT COUNT(*) as count FROM users');
  const staffCount = query.get('SELECT COUNT(*) as count FROM users WHERE role_id != 1');
  console.log(`Verification: Total Users: ${userCount.count}, Total Staff (Employees + Leads): ${staffCount.count}`);
}
