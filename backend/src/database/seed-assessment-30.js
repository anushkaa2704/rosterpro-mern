import { db, query } from './db.js';
import bcrypt from 'bcryptjs';

export function seedAssessmentData() {
  console.log('[Seed 30] Initializing the official Datastraw Assessment 30-person workforce dataset...');

  try {
    query.run('SET FOREIGN_KEY_CHECKS = 0;');
  } catch (e) {
    try { db.exec('PRAGMA foreign_keys = OFF;'); } catch (e2) {}
  }

  // 1. Wipe old operational data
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
    DELETE FROM employee_assignments;
    DELETE FROM leave_requests;
    DELETE FROM employee_leave_balances;
    DELETE FROM employee_weekly_offs;
    DELETE FROM compoff_earnings;
    DELETE FROM compoff_usages;
    DELETE FROM availability_records;
    DELETE FROM availability_restrictions;
    DELETE FROM brand_processes;
    DELETE FROM calendar_date_overrides;
    DELETE FROM brands;
    DELETE FROM pod_memberships;
    DELETE FROM users WHERE role_id != 1;
    UPDATE pods SET lead_id = NULL;
  `);

  const salt = bcrypt.genSaltSync(10);
  const podLeadHash = bcrypt.hashSync('PodLead123!', salt);
  const employeeHash = bcrypt.hashSync('Employee123!', salt);

  // 2. Fetch Pods
  const alphaPod = query.get("SELECT id FROM pods WHERE code LIKE '%ALPHA%'") || { id: 16 };
  const betaPod = query.get("SELECT id FROM pods WHERE code LIKE '%BETA%'") || { id: 17 };
  const gammaPod = query.get("SELECT id FROM pods WHERE code LIKE '%GAMMA%'") || { id: 18 };

  // 3. Fetch Processes
  const csProc = query.get("SELECT id FROM processes WHERE code = 'CS'") || { id: 21 };
  const accProc = query.get("SELECT id FROM processes WHERE code = 'ACC'") || { id: 22 };
  const retProc = query.get("SELECT id FROM processes WHERE code LIKE '%RET%'") || { id: 23 };
  const ndrProc = query.get("SELECT id FROM processes WHERE code = 'NDR'") || { id: 24 };

  // 4. Seed D2C Brands (80% Dedicated, 20% Shared)
  const brandsData = [
    { name: 'AuraStyle Fashion', code: 'AURA', cal: '365_DAYS', type: 'DEDICATED', sla: 100 },
    { name: 'UrbanKicks D2C', code: 'URBAN', cal: 'MON_SAT', type: 'DEDICATED', sla: 99.5 },
    { name: 'GlowSkin Organics', code: 'GLOW', cal: 'CUSTOM_SCHEDULE', type: 'SHARED', sla: 99.0 },
    { name: 'NovaWear D2C', code: 'NOVA', cal: 'CUSTOM_SCHEDULE', type: 'SHARED', sla: 98.5 },
    { name: 'ApexGear Athletics', code: 'APEX', cal: 'MON_SAT', type: 'DEDICATED', sla: 99.0 },
    { name: 'PureVeda Wellness', code: 'VEDA', cal: '365_DAYS', type: 'DEDICATED', sla: 100 }
  ];

  const brandMap = {};
  for (const b of brandsData) {
    const res = query.run(`
      INSERT INTO brands (name, code, operating_calendar, allocation_type, sla_target, description, status)
      VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')
    `, [b.name, b.code, b.cal, b.type, b.sla, `${b.name} operating under ${b.cal} calendar SLA`]);
    brandMap[b.code] = res.lastInsertRowid;
  }

  // Auto-attach all processes to each brand
  const allProcs = [csProc.id, accProc.id, retProc.id, ndrProc.id];
  for (const bCode in brandMap) {
    const bId = brandMap[bCode];
    for (const pId of allProcs) {
      const existing = query.get('SELECT id FROM brand_processes WHERE brand_id = ? AND process_id = ?', [bId, pId]);
      if (!existing) {
        query.run(`
          INSERT INTO brand_processes (brand_id, process_id, status, min_staffing, target_staffing)
          VALUES (?, ?, 'ACTIVE', 1, 1)
        `, [bId, pId]);
      }
    }
  }

  // 5. Seed Exactly 30 Personnel: 3 Pod Leads + 27 Frontline Specialists (10 per Pod)
  const workforce = [
    // --- POD ALPHA (10 members) ---
    { id: 'EMP-01', name: 'Priya Sharma', email: 'priya.lead@rosterpro.com', role: 2, pod: alphaPod.id, desig: 'Pod Lead / Supervisor', brand: 'AURA', proc: csProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-02', name: 'Rohan Mehta', email: 'rohan.mehta@rosterpro.com', role: 3, pod: alphaPod.id, desig: 'Customer Support Specialist', brand: 'AURA', proc: csProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-03', name: 'Aarav Patel', email: 'aarav.patel@rosterpro.com', role: 3, pod: alphaPod.id, desig: 'Cart Conversion Specialist', brand: 'AURA', proc: accProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-04', name: 'Ananya Iyer', email: 'ananya.iyer@rosterpro.com', role: 3, pod: alphaPod.id, desig: 'Customer Retention Specialist', brand: 'AURA', proc: retProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-05', name: 'Kabir Joshi', email: 'kabir.joshi@rosterpro.com', role: 3, pod: alphaPod.id, desig: 'NDR Logistics Specialist', brand: 'AURA', proc: ndrProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-06', name: 'Meera Nair', email: 'meera.nair@rosterpro.com', role: 3, pod: alphaPod.id, desig: 'Customer Support Specialist', brand: 'URBAN', proc: csProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-07', name: 'Siddharth Rao', email: 'siddharth.rao@rosterpro.com', role: 3, pod: alphaPod.id, desig: 'Cart Conversion Specialist', brand: 'URBAN', proc: accProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-08', name: 'Neha Gupta', email: 'neha.gupta@rosterpro.com', role: 3, pod: alphaPod.id, desig: 'Customer Retention Specialist', brand: 'URBAN', proc: retProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-09', name: 'Aditya Kulkarni', email: 'aditya.k@rosterpro.com', role: 3, pod: alphaPod.id, desig: 'Shared Operations Specialist', brand: 'GLOW', proc: csProc.id, type: 'SHARED', isPri: 1 },
    { id: 'EMP-10', name: 'Pooja Bhat', email: 'pooja.bhat@rosterpro.com', role: 3, pod: alphaPod.id, desig: 'Shared Conversion Specialist', brand: 'NOVA', proc: accProc.id, type: 'SHARED', isPri: 1 },

    // --- POD BETA (10 members) ---
    { id: 'EMP-11', name: 'Kavita Lead', email: 'kavita.lead@rosterpro.com', role: 2, pod: betaPod.id, desig: 'Pod Lead / Supervisor', brand: 'URBAN', proc: retProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-12', name: 'Amit Patel', email: 'amit.patel@rosterpro.com', role: 3, pod: betaPod.id, desig: 'Customer Support Specialist', brand: 'URBAN', proc: csProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-13', name: 'Vikram Singh', email: 'vikram.singh@rosterpro.com', role: 3, pod: betaPod.id, desig: 'NDR Logistics Specialist', brand: 'URBAN', proc: ndrProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-14', name: 'Tanvi Shah', email: 'tanvi.shah@rosterpro.com', role: 3, pod: betaPod.id, desig: 'Customer Support Specialist', brand: 'APEX', proc: csProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-15', name: 'Kunal Deshmukh', email: 'kunal.d@rosterpro.com', role: 3, pod: betaPod.id, desig: 'Cart Conversion Specialist', brand: 'APEX', proc: accProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-16', name: 'Isha Reddy', email: 'isha.reddy@rosterpro.com', role: 3, pod: betaPod.id, desig: 'Customer Retention Specialist', brand: 'APEX', proc: retProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-17', name: 'Nikhil Saxena', email: 'nikhil.s@rosterpro.com', role: 3, pod: betaPod.id, desig: 'NDR Logistics Specialist', brand: 'APEX', proc: ndrProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-18', name: 'Ritu Sen', email: 'ritu.sen@rosterpro.com', role: 3, pod: betaPod.id, desig: 'Customer Support Specialist', brand: 'AURA', proc: csProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-19', name: 'Varun Chopra', email: 'varun.c@rosterpro.com', role: 3, pod: betaPod.id, desig: 'Shared Operations Specialist', brand: 'GLOW', proc: retProc.id, type: 'SHARED', isPri: 1 },
    { id: 'EMP-20', name: 'Sneha Roy', email: 'sneha.roy@rosterpro.com', role: 3, pod: betaPod.id, desig: 'Shared Logistics Specialist', brand: 'NOVA', proc: ndrProc.id, type: 'SHARED', isPri: 1 },

    // --- POD GAMMA (10 members) ---
    { id: 'EMP-21', name: 'Rahul Verma', email: 'rahul.lead@rosterpro.com', role: 2, pod: gammaPod.id, desig: 'Pod Lead / Supervisor', brand: 'VEDA', proc: csProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-22', name: 'Divya Pillai', email: 'divya.pillai@rosterpro.com', role: 3, pod: gammaPod.id, desig: 'Customer Support Specialist', brand: 'VEDA', proc: csProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-23', name: 'Arjun Nambiar', email: 'arjun.n@rosterpro.com', role: 3, pod: gammaPod.id, desig: 'Cart Conversion Specialist', brand: 'VEDA', proc: accProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-24', name: 'Swati Menon', email: 'swati.menon@rosterpro.com', role: 3, pod: gammaPod.id, desig: 'Customer Retention Specialist', brand: 'VEDA', proc: retProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-25', name: 'Gaurav Das', email: 'gaurav.das@rosterpro.com', role: 3, pod: gammaPod.id, desig: 'NDR Logistics Specialist', brand: 'VEDA', proc: ndrProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-26', name: 'Pallavi Bose', email: 'pallavi.b@rosterpro.com', role: 3, pod: gammaPod.id, desig: 'Customer Support Specialist', brand: 'AURA', proc: csProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-27', name: 'Deepak Sharma', email: 'deepak.s@rosterpro.com', role: 3, pod: gammaPod.id, desig: 'Cart Conversion Specialist', brand: 'URBAN', proc: accProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-28', name: 'Kiran Mathur', email: 'kiran.m@rosterpro.com', role: 3, pod: gammaPod.id, desig: 'Customer Retention Specialist', brand: 'APEX', proc: retProc.id, type: 'DEDICATED', isPri: 1 },
    { id: 'EMP-29', name: 'Rupal Jain', email: 'rupal.jain@rosterpro.com', role: 3, pod: gammaPod.id, desig: 'Shared Support Specialist', brand: 'GLOW', proc: csProc.id, type: 'SHARED', isPri: 1 },
    { id: 'EMP-30', name: 'Harsh Vardhan', email: 'harsh.v@rosterpro.com', role: 3, pod: gammaPod.id, desig: 'Shared Retention Specialist', brand: 'NOVA', proc: retProc.id, type: 'SHARED', isPri: 1 }
  ];

  for (const person of workforce) {
    const pwHash = person.role === 2 ? podLeadHash : employeeHash;

    const uRes = query.run(`
      INSERT INTO users (
        employee_id, name, email, password_hash, role_id, phone, designation, department,
        employment_type, status, joining_date, work_location, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Operations', 'FULL_TIME', 'ACTIVE', '2026-01-15', 'Headquarters (Mumbai)', 1)
    `, [person.id, person.name, person.email, pwHash, person.role, '+91-98200110' + person.id.replace('EMP-', ''), person.desig]);

    const uId = uRes.lastInsertRowid;

    // Map pod membership
    query.run(`
      INSERT INTO pod_memberships (user_id, pod_id, is_lead)
      VALUES (?, ?, ?)
    `, [uId, person.pod, person.role === 2 ? 1 : 0]);

    // Set lead if pod lead
    if (person.role === 2) {
      query.run(`UPDATE pods SET lead_id = ? WHERE id = ?`, [uId, person.pod]);
    }

    // Map primary brand assignment
    const bId = brandMap[person.brand];
    query.run(`
      INSERT INTO employee_assignments (
        user_id, brand_id, process_id, assignment_type, is_primary, start_date, status
      ) VALUES (?, ?, ?, ?, ?, '2026-11-01', 'ACTIVE')
    `, [uId, bId, person.proc, person.type, person.isPri]);
  }

  try {
    query.run('SET FOREIGN_KEY_CHECKS = 1;');
  } catch (e) {
    try { db.exec('PRAGMA foreign_keys = ON;'); } catch (e2) {}
  }

  console.log('[Seed 30] Complete! Successfully seeded 30 Personnel, 3 Pods, 6 Brands.');
  return { success: true, count: workforce.length };
}

// If run directly from terminal
if (process.argv[1]?.endsWith('seed-assessment-30.js')) {
  try {
    seedAssessmentData();
  } catch (err) {
    console.error('[Seed 30 Error]', err);
    process.exit(1);
  }
}
