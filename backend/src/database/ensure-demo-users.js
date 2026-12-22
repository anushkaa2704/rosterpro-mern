import { query } from './db.js';
import bcrypt from 'bcryptjs';

const hash = bcrypt.hashSync('Password123!', 10);

// 1. Admin
let admin = query.get("SELECT id FROM users WHERE email = 'admin@rosterpro.com'");
if (!admin) {
  query.run(
    "INSERT INTO users (name, email, password_hash, role_id, is_active) VALUES (?, ?, ?, ?, 1)",
    ['Sarah Jenkins', 'admin@rosterpro.com', hash, 1]
  );
}

// 2. Pod Lead: priya.lead@rosterpro.com
let lead = query.get("SELECT id FROM users WHERE email = 'priya.lead@rosterpro.com'");
if (!lead) {
  const res = query.run(
    "INSERT INTO users (name, email, password_hash, role_id, is_active) VALUES (?, ?, ?, ?, 1)",
    ['Priya Sharma', 'priya.lead@rosterpro.com', hash, 2]
  );
  lead = { id: res.lastInsertRowid };
}

// Also update priyasharma@rosterpro.com password hash if it exists
query.run("UPDATE users SET password_hash = ? WHERE email = 'priyasharma@rosterpro.com'", [hash]);

// 3. Employee: rohan.mehta@rosterpro.com
let emp = query.get("SELECT id FROM users WHERE email = 'rohan.mehta@rosterpro.com'");
if (!emp) {
  const res = query.run(
    "INSERT INTO users (name, email, password_hash, role_id, is_active) VALUES (?, ?, ?, ?, 1)",
    ['Rohan Mehta', 'rohan.mehta@rosterpro.com', hash, 3]
  );
  emp = { id: res.lastInsertRowid };
}

// Ensure Pod Alpha links to lead and emp
const podAlpha = query.get("SELECT id FROM pods WHERE code = 'POD-ALPHA'");
if (podAlpha && lead) {
  query.run("UPDATE pods SET lead_id = ? WHERE id = ?", [lead.id, podAlpha.id]);
  const pmLead = query.get("SELECT id FROM pod_memberships WHERE user_id = ? AND pod_id = ?", [lead.id, podAlpha.id]);
  if (!pmLead) {
    query.run("INSERT INTO pod_memberships (pod_id, user_id, is_lead) VALUES (?, ?, 1)", [podAlpha.id, lead.id]);
  }
  if (emp) {
    const pmEmp = query.get("SELECT id FROM pod_memberships WHERE user_id = ? AND pod_id = ?", [emp.id, podAlpha.id]);
    if (!pmEmp) {
      query.run("INSERT INTO pod_memberships (pod_id, user_id, is_lead) VALUES (?, ?, 0)", [podAlpha.id, emp.id]);
    }
  }
}

console.log('Setup finished successfully!');
console.log('All Users:', query.all("SELECT u.id, u.name, u.email, r.name as role FROM users u JOIN roles r ON u.role_id = r.id"));
console.log('Pod Memberships:', query.all("SELECT * FROM pod_memberships"));
