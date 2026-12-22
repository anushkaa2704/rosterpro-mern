import { db, query } from './db.js';
import bcrypt from 'bcryptjs';

export function seedRubricScenario() {
  console.log('[Scenario Seed] Priming database for the 4-Stage Test Walkthrough...');

  db.exec('PRAGMA foreign_keys = OFF;');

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
  db.exec('DELETE FROM pod_memberships;');

  // 4. Wipe all users
  db.exec('DELETE FROM users;');

  // 4b. Ensure Roles exist
  query.run("INSERT OR IGNORE INTO roles (id, name, description) VALUES (1, 'ADMIN', 'Super Administrator')");
  query.run("INSERT OR IGNORE INTO roles (id, name, description) VALUES (2, 'POD_LEAD', 'Pod Lead Supervisor')");
  query.run("INSERT OR IGNORE INTO roles (id, name, description) VALUES (3, 'EMPLOYEE', 'Operations Specialist')");

  // 4c. Ensure Leave Policies exist
  const policies = [
    { type: 'CASUAL', name: 'Casual Leave (CL)', allowance: 12, paid: 1 },
    { type: 'SICK', name: 'Sick Leave (SL)', allowance: 10, paid: 1 },
    { type: 'EARNED', name: 'Earned / Annual Leave (EL)', allowance: 15, paid: 1 },
    { type: 'UNPAID', name: 'Leave Without Pay (LWP)', allowance: 30, paid: 0 },
    { type: 'COMP_OFF', name: 'Compensatory Off', allowance: 10, paid: 1 }
  ];
  for (const pol of policies) {
    query.run(`
      INSERT OR IGNORE INTO leave_policies (leave_type, name, annual_allowance, is_paid)
      VALUES (?, ?, ?, ?)
    `, [pol.type, pol.name, pol.allowance, pol.paid]);
  }

  // 5. Ensure Processes exist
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

  // 6. Ensure Core D2C Brands exist
  const brandsData = [
    { name: 'GlowSkin Organics', code: 'GLOW', cal: 'CUSTOM_SCHEDULE', type: 'SHARED', sla: 99.0 },
    { name: 'AuraStyle Fashion', code: 'AURA', cal: '365_DAYS', type: 'DEDICATED', sla: 100 },
    { name: 'UrbanKicks D2C', code: 'URBAN', cal: 'MON_SAT', type: 'DEDICATED', sla: 99.5 },
    { name: 'NovaWear D2C', code: 'NOVA', cal: 'CUSTOM_SCHEDULE', type: 'SHARED', sla: 98.5 },
    { name: 'ApexGear Athletics', code: 'APEX', cal: 'MON_SAT', type: 'DEDICATED', sla: 99.0 },
    { name: 'PureVeda Wellness', code: 'VEDA', cal: '365_DAYS', type: 'DEDICATED', sla: 100 }
  ];

  const brandMap = {};
  for (const b of brandsData) {
    let brandRow = query.get('SELECT id FROM brands WHERE code = ?', [b.code]);
    if (!brandRow) {
      const res = query.run(`
        INSERT INTO brands (name, code, operating_calendar, allocation_type, sla_target, description, status)
        VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')
      `, [b.name, b.code, b.cal, b.type, b.sla, `${b.name} operating under ${b.cal} calendar SLA`]);
      brandRow = { id: res.lastInsertRowid };
    }
    brandMap[b.code] = brandRow.id;

    // Attach all 4 processes to each brand in brand_processes
    for (const prCode in procMap) {
      const procId = procMap[prCode];
      query.run(`
        INSERT OR IGNORE INTO brand_processes (brand_id, process_id, status, min_staffing, target_staffing)
        VALUES (?, ?, 'ACTIVE', 1, 1)
      `, [brandRow.id, procId]);
    }
  }

  // 7. Ensure Pods exist
  const podsData = [
    { name: 'Pod Alpha - Omnichannel', code: 'POD-ALPHA', desc: 'Omnichannel customer experience support pod' },
    { name: 'Pod Beta - Apparel & Lifestyle', code: 'POD-BETA', desc: 'Specialized pod for apparel & lifestyle brands' },
    { name: 'Pod Gamma - Health & Wellness', code: 'POD-GAMMA', desc: 'Specialized pod for beauty, health & wellness brands' }
  ];

  const podMap = {};
  for (const p of podsData) {
    let existingPod = query.get('SELECT id FROM pods WHERE code = ?', [p.code]);
    if (!existingPod) {
      const res = query.run('INSERT INTO pods (name, code, description, lead_id) VALUES (?, ?, ?, NULL)', [p.name, p.code, p.desc]);
      existingPod = { id: res.lastInsertRowid };
    }
    podMap[p.code] = existingPod.id;
  }

  // Password Hashes
  const salt = bcrypt.genSaltSync(10);
  const adminHash = bcrypt.hashSync('Admin123!', salt);
  const leadHash = bcrypt.hashSync('PodLead123!', salt);
  const empHash = bcrypt.hashSync('Employee123!', salt);

  // 8. Seed Stage Baseline Users:
  // A. Super Admin (Sarah Jenkins)
  const adminRes = query.run(`
    INSERT INTO users (employee_id, name, email, password_hash, role_id, is_active, status, department)
    VALUES ('EMP-001', 'Sarah Jenkins', 'admin@rosterpro.com', ?, 1, 1, 'ACTIVE', 'Executive Leadership')
  `, [adminHash]);

  // B. Pod Beta Lead (Priya Sharma - priya.lead@rosterpro.com)
  const priyaRes = query.run(`
    INSERT INTO users (employee_id, name, email, password_hash, role_id, is_active, status, designation, department)
    VALUES ('EMP-1002', 'Priya Sharma', 'priya.lead@rosterpro.com', ?, 2, 1, 'ACTIVE', 'Pod Lead / Supervisor', 'Operations Leadership')
  `, [leadHash]);
  const priyaId = priyaRes.lastInsertRowid;

  // Link Priya as Lead of Pod Beta
  query.run('UPDATE pods SET lead_id = ? WHERE id = ?', [priyaId, podMap['POD-BETA']]);
  query.run('INSERT INTO pod_memberships (pod_id, user_id, is_lead) VALUES (?, ?, 1)', [podMap['POD-BETA'], priyaId]);

  // C. Pod Beta Specialist 1 (Rohan Mehta - rohan.mehta@rosterpro.com)
  const rohanRes = query.run(`
    INSERT INTO users (employee_id, name, email, password_hash, role_id, is_active, status, designation, department)
    VALUES ('EMP-1003', 'Rohan Mehta', 'rohan.mehta@rosterpro.com', ?, 3, 1, 'ACTIVE', 'Customer Support Specialist', 'Customer Experience')
  `, [empHash]);
  const rohanId = rohanRes.lastInsertRowid;

  query.run('INSERT INTO pod_memberships (pod_id, user_id, is_lead) VALUES (?, ?, 0)', [podMap['POD-BETA'], rohanId]);
  query.run(`
    INSERT INTO employee_assignments (user_id, brand_id, process_id, assignment_type, is_primary, start_date, status)
    VALUES (?, ?, ?, 'DEDICATED', 1, '2026-01-01', 'ACTIVE')
  `, [rohanId, brandMap['GLOW'], procMap['CS']]);

  // D. Pod Beta Specialist 2 (Amit Patel - amit.patel@rosterpro.com)
  const amitRes = query.run(`
    INSERT INTO users (employee_id, name, email, password_hash, role_id, is_active, status, designation, department)
    VALUES ('EMP-1004', 'Amit Patel', 'amit.patel@rosterpro.com', ?, 3, 1, 'ACTIVE', 'Customer Support Specialist', 'Customer Experience')
  `, [empHash]);
  const amitId = amitRes.lastInsertRowid;

  query.run('INSERT INTO pod_memberships (pod_id, user_id, is_lead) VALUES (?, ?, 0)', [podMap['POD-BETA'], amitId]);
  query.run(`
    INSERT INTO employee_assignments (user_id, brand_id, process_id, assignment_type, is_primary, start_date, status)
    VALUES (?, ?, ?, 'DEDICATED', 1, '2026-01-01', 'ACTIVE')
  `, [amitId, brandMap['URBAN'], procMap['CS']]);

  // E. Leave policies & balances for Rohan Mehta & Amit Patel
  for (const empId of [rohanId, amitId]) {
    query.run(`
      INSERT OR REPLACE INTO employee_leave_balances (user_id, leave_type, year, allocated_days, used_days, pending_days, remaining_days)
      VALUES 
        (?, 'CASUAL', 2026, 12, 0, 0, 12),
        (?, 'SICK', 2026, 10, 0, 0, 10),
        (?, 'EARNED', 2026, 15, 0, 0, 15)
    `, [empId, empId, empId]);
  }

  db.exec('PRAGMA foreign_keys = ON;');

  console.log('[Scenario Seed] Database primed successfully!');
  console.log('--- Initial Accounts ---');
  console.log('1. Super Admin: admin@rosterpro.com (Password: Admin123!)');
  console.log('2. Pod Beta Lead: priya.lead@rosterpro.com (Password: PodLead123!)');
  console.log('3. Operations Specialist: rohan.mehta@rosterpro.com (Password: Employee123!)');
  console.log('4. Operations Specialist: amit.patel@rosterpro.com (Password: Employee123!)');
  console.log('--- Ready for Stage 1: Add Kavita Lead (Pod Gamma) and Vikram Singh (Pod Beta) ---');
}

if (process.argv[1]?.endsWith('seed-rubric-scenario.js')) {
  seedRubricScenario();
}
