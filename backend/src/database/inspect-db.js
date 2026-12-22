import { db, query } from './db.js';

console.log('\n======================================================');
console.log('       ROSTERPRO DATABASE REAL-TIME INSPECTOR');
console.log('======================================================\n');

const targetTable = process.argv[2]?.toLowerCase();

if (targetTable) {
  try {
    const rows = query.all(`SELECT * FROM ${targetTable} LIMIT 100`);
    console.log(`[TABLE: ${targetTable.toUpperCase()}] (${rows.length} rows)`);
    console.table(rows);
  } catch (err) {
    console.error(`Error querying table '${targetTable}':`, err.message);
  }
  process.exit(0);
}

// 1. Users Table
console.log('------------------------------------------------------');
console.log('1. USERS (users)');
console.log('------------------------------------------------------');
const users = query.all(`
  SELECT 
    u.id,
    u.employee_id,
    u.name,
    u.email,
    r.name AS role,
    u.status,
    p.name AS pod
  FROM users u
  LEFT JOIN roles r ON u.role_id = r.id
  LEFT JOIN pod_memberships pm ON u.id = pm.user_id
  LEFT JOIN pods p ON pm.pod_id = p.id
  ORDER BY u.id ASC
`);
console.table(users);

// 2. Pods Table
console.log('\n------------------------------------------------------');
console.log('2. PODS & LEADERSHIP (pods)');
console.log('------------------------------------------------------');
const pods = query.all(`
  SELECT 
    p.id,
    p.code,
    p.name,
    u.name AS lead_name,
    (SELECT COUNT(*) FROM pod_memberships pm WHERE pm.pod_id = p.id) AS member_count
  FROM pods p
  LEFT JOIN users u ON p.lead_id = u.id
  ORDER BY p.id ASC
`);
console.table(pods);

// 3. Employee Assignments Table
console.log('\n------------------------------------------------------');
console.log('3. BRAND & PROCESS ASSIGNMENTS (employee_assignments)');
console.log('------------------------------------------------------');
const assignments = query.all(`
  SELECT 
    ea.id,
    u.name AS employee_name,
    b.name AS brand_name,
    pr.code AS process_code,
    ea.assignment_type,
    ea.is_primary,
    ea.status
  FROM employee_assignments ea
  JOIN users u ON ea.user_id = u.id
  JOIN brands b ON ea.brand_id = b.id
  JOIN processes pr ON ea.process_id = pr.id
  ORDER BY ea.id ASC
`);
console.table(assignments.length ? assignments : [{ Status: 'No assignments recorded yet' }]);

// 4. Leave Requests Table
console.log('\n------------------------------------------------------');
console.log('4. LEAVE REQUESTS (leave_requests)');
console.log('------------------------------------------------------');
const leaves = query.all(`
  SELECT 
    lr.id,
    u.name AS employee,
    lr.leave_type,
    lr.start_date,
    lr.end_date,
    lr.duration_days AS days,
    lr.status,
    lr.pod_lead_recommendation AS lead_rec,
    lr.review_notes
  FROM leave_requests lr
  JOIN users u ON lr.user_id = u.id
  ORDER BY lr.id DESC
`);
console.table(leaves.length ? leaves : [{ Status: 'No leave requests recorded yet' }]);

// 5. Rosters & Shift Counts
console.log('\n------------------------------------------------------');
console.log('5. GENERATED ROSTERS (rosters)');
console.log('------------------------------------------------------');
const rosters = query.all(`
  SELECT 
    r.id,
    r.code,
    r.month,
    r.scope,
    r.status,
    r.current_version,
    (SELECT COUNT(*) FROM roster_schedules rs WHERE rs.month = r.month) AS total_shifts
  FROM rosters r
  ORDER BY r.id DESC
`);
console.table(rosters.length ? rosters : [{ Status: 'No rosters generated yet' }]);

// 6. Coverage Gaps / Violations
console.log('\n------------------------------------------------------');
console.log('6. ROSTER COVERAGE GAPS (roster_coverage_gaps)');
console.log('------------------------------------------------------');
const gaps = query.all(`
  SELECT 
    rcg.id,
    rcg.date,
    b.name AS brand,
    pr.code AS process,
    rcg.required_staffing AS required,
    rcg.assigned_staffing AS assigned,
    rcg.shortage,
    rcg.reason
  FROM roster_coverage_gaps rcg
  JOIN brands b ON rcg.brand_id = b.id
  JOIN processes pr ON rcg.process_id = pr.id
  ORDER BY rcg.date ASC
  LIMIT 10
`);
console.table(gaps.length ? gaps : [{ Status: 'No coverage gaps / understaffing detected' }]);

console.log('\n[Tip] To view any single table with all columns, run:');
console.log('      node backend/src/database/inspect-db.js <tableName>');
console.log('      e.g.: node backend/src/database/inspect-db.js users\n');
