import bcrypt from 'bcryptjs';
import { db, initSchema, query } from './db.js';

export function seedDatabase() {
  console.log('[Seed] Initializing database schema...');
  initSchema();

  query.exec('BEGIN TRANSACTION;');
  try {
    console.log('[Seed] Refreshing existing dataset...');
    // Clean existing tables in reverse relational order
    query.exec(`
      DELETE FROM notifications;
      DELETE FROM roster_schedules;
      DELETE FROM roster_assignments;
      DELETE FROM roster_coverage_gaps;
      DELETE FROM roster_conflicts;
      DELETE FROM roster_versions;
      DELETE FROM rosters;
      DELETE FROM employee_weekly_offs;
      DELETE FROM employee_leave_balances;
      DELETE FROM leave_policies;
      DELETE FROM leave_requests;
      DELETE FROM employee_assignments;
      DELETE FROM calendar_holidays;
      DELETE FROM operating_schedules;
      DELETE FROM brand_processes;
      DELETE FROM pod_memberships;
      DELETE FROM processes;
      DELETE FROM brands;
      DELETE FROM pods;
      DELETE FROM users;
      DELETE FROM roles;
    `);

    console.log('[Seed] Seeding Roles...');
    query.run(`INSERT INTO roles (id, name, description) VALUES 
      (1, 'ADMIN', 'Super Admin with organization-wide administrative and scheduling control'),
      (2, 'POD_LEAD', 'Pod Leader with supervisory access over assigned pod team members and schedules'),
      (3, 'EMPLOYEE', 'Operational specialist with self-service schedule, shift, and leave access');
    `);

    console.log('[Seed] Hashing Super Admin password...');
    const salt = bcrypt.genSaltSync(10);
    const adminHash = bcrypt.hashSync('AdminPassword123!', salt);

    console.log('[Seed] Seeding Super Admin (Sarah Jenkins)...');
    const adminUser = query.run(`
      INSERT INTO users (
        employee_id, name, email, password_hash, role_id, phone, 
        designation, department, employment_type, status, joining_date, work_location, admin_notes, is_active
      )
      VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `, [
      'EMP-0001', 'Sarah Jenkins', 'admin@rosterpro.com', adminHash, '+1-555-0100',
      'Operations Director', 'Operations Management', 'FULL_TIME', 'ACTIVE', '2024-01-15', 
      'Headquarters (Mumbai)', 'Master admin with system-wide authorization'
    ]);
    const adminId = adminUser.lastInsertRowid;

    console.log('[Seed] Seeding 3 Operational Pods...');
    const pod1 = query.run(`
      INSERT INTO pods (name, code, description, lead_id)
      VALUES (?, ?, ?, NULL)
    `, ['Pod Alpha - Omnichannel', 'POD-ALPHA', 'Dedicated to high-velocity omnichannel D2C consumer brands']);
    const pod1Id = pod1.lastInsertRowid;

    const pod2 = query.run(`
      INSERT INTO pods (name, code, description, lead_id)
      VALUES (?, ?, ?, NULL)
    `, ['Pod Beta - Apparel & Lifestyle', 'POD-BETA', 'Specializing in fast-fashion, accessories and lifestyle support queues']);
    const pod2Id = pod2.lastInsertRowid;

    const pod3 = query.run(`
      INSERT INTO pods (name, code, description, lead_id)
      VALUES (?, ?, ?, NULL)
    `, ['Pod Gamma - Health & Wellness', 'POD-GAMMA', 'Managing customer retention and fulfillment for wellness & nutrition brands']);
    const pod3Id = pod3.lastInsertRowid;

    console.log('[Seed] Seeding 4 Operational Processes...');
    const pCS = query.run(`INSERT INTO processes (name, code, priority, description, status) VALUES ('Customer Support', 'CS', 'HIGH', 'Inbound omnichannel chat, ticket resolution, order inquiries', 'ACTIVE')`).lastInsertRowid;
    const pACC = query.run(`INSERT INTO processes (name, code, priority, description, status) VALUES ('Abandoned Cart Conversion', 'ACC', 'CRITICAL', 'Real-time outbound WhatsApp and call recovery for dropped carts', 'ACTIVE')`).lastInsertRowid;
    const pRET = query.run(`INSERT INTO processes (name, code, priority, description, status) VALUES ('Customer Retention', 'RETENTION', 'HIGH', 'Proactive churn mitigation, loyalty rewards and satisfaction surveys', 'ACTIVE')`).lastInsertRowid;
    const pNDR = query.run(`INSERT INTO processes (name, code, priority, description, status) VALUES ('Non-Delivery Reports', 'NDR', 'CRITICAL', 'Courier logistics exception handling and address re-validation', 'ACTIVE')`).lastInsertRowid;

    console.log('[Seed] Seeding 3 Core D2C Brands...');
    const b1 = query.run(`
      INSERT INTO brands (name, code, operating_calendar, allocation_type, sla_target, description, contact_email, contact_phone, status)
      VALUES ('AuraStyle Fashion', 'AURA', '365_DAYS', 'DEDICATED', 100.0, '365-day high-volume apparel line requiring continuous coverage', 'support@aurastyle.com', '+91-22-6800-1001', 'ACTIVE')
    `).lastInsertRowid;

    const b2 = query.run(`
      INSERT INTO brands (name, code, operating_calendar, allocation_type, sla_target, description, contact_email, contact_phone, status)
      VALUES ('GlowSkin Organics', 'GLOW', 'EXCEPT_SUNDAYS', 'SHARED', 99.5, 'Skincare and cosmetics brand operating Monday through Saturday (Closed Sundays)', 'ops@glowskin.in', '+91-22-6800-1002', 'ACTIVE')
    `).lastInsertRowid;

    const b3 = query.run(`
      INSERT INTO brands (name, code, operating_calendar, allocation_type, sla_target, description, contact_email, contact_phone, status)
      VALUES ('UrbanKicks D2C', 'URBAN', 'EXCEPT_HOLIDAYS', 'DEDICATED', 100.0, 'Footwear and activewear brand running Monday to Saturday (Public Holidays Closed)', 'hello@urbankicks.co', '+91-22-6800-1003', 'ACTIVE')
    `).lastInsertRowid;

    console.log('[Seed] Seeding Configurable Brand Processes & Staffing Specs...');
    const brandProcessConfigs = [
      // AuraStyle (Brand 1): 4 processes (365 Days continuous coverage)
      { brandId: b1, procId: pCS, cal: '365_DAYS', hours: '08:00 - 23:30', min: 2, target: 3, max: 5, cont: 1, notes: 'Continuous daily customer chat & voice queue' },
      { brandId: b1, procId: pACC, cal: 'MON_TO_SAT', hours: '09:00 - 20:00', min: 1, target: 2, max: 3, cont: 0, notes: 'Cart recovery outbound calls except Sundays' },
      { brandId: b1, procId: pRET, cal: 'MON_TO_FRI', hours: '09:00 - 18:00', min: 1, target: 1, max: 2, cont: 0, notes: 'VIP loyalty retention queue weekdays only' },
      { brandId: b1, procId: pNDR, cal: 'MON_TO_SAT', hours: '09:00 - 19:00', min: 1, target: 2, max: 3, cont: 0, notes: 'Courier exception resolution desk' },

      // GlowSkin (Brand 2): 4 processes (Closed Sundays)
      { brandId: b2, procId: pCS, cal: 'MON_TO_SAT', hours: '09:00 - 19:00', min: 1, target: 2, max: 3, cont: 0, notes: 'Closed on Sundays by client policy' },
      { brandId: b2, procId: pACC, cal: 'MON_TO_SAT', hours: '10:00 - 19:00', min: 1, target: 1, max: 2, cont: 0, notes: 'Monday to Saturday outbound desk' },
      { brandId: b2, procId: pRET, cal: 'MON_TO_FRI', hours: '09:00 - 18:00', min: 1, target: 1, max: 2, cont: 0, notes: 'Weekdays customer feedback desk' },
      { brandId: b2, procId: pNDR, cal: 'MON_TO_SAT', hours: '10:00 - 19:00', min: 1, target: 1, max: 2, cont: 0, notes: 'Warehouse delivery coordination' },

      // UrbanKicks (Brand 3): 4 processes (Closed Sundays & Public Holidays)
      { brandId: b3, procId: pCS, cal: 'MON_TO_SAT', hours: '08:00 - 22:00', min: 1, target: 2, max: 4, cont: 0, notes: 'Active Mon-Sat for sneaker drops' },
      { brandId: b3, procId: pACC, cal: 'MON_TO_SAT', hours: '09:00 - 21:00', min: 1, target: 2, max: 3, cont: 0, notes: 'Weekend cart followups' },
      { brandId: b3, procId: pRET, cal: 'MON_TO_SAT', hours: '10:00 - 18:00', min: 1, target: 1, max: 2, cont: 0, notes: 'Return & replacement concierge' },
      { brandId: b3, procId: pNDR, cal: 'MON_TO_SAT', hours: '09:00 - 19:00', min: 1, target: 2, max: 3, cont: 0, notes: 'Fast logistics delivery exceptions' }
    ];

    const dayNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    for (const bpc of brandProcessConfigs) {
      const res = query.run(`
        INSERT INTO brand_processes (
          brand_id, process_id, operating_hours, status, 
          min_staffing, target_staffing, max_staffing, continuous_coverage, calendar_type, notes
        )
        VALUES (?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?)
      `, [bpc.brandId, bpc.procId, bpc.hours, bpc.min, bpc.target, bpc.max, bpc.cont, bpc.cal, bpc.notes]);
      
      const bpId = res.lastInsertRowid;

      // Seed 7-Day Operating Schedules
      for (let day = 0; day <= 6; day++) {
        let isOpen = 1;
        let reqStaffing = bpc.min;

        if (bpc.cal === 'MON_TO_SAT' && day === 0) {
          isOpen = 0; // Sunday Closed
          reqStaffing = 0;
        } else if (bpc.cal === 'MON_TO_FRI' && (day === 0 || day === 6)) {
          isOpen = 0; // Weekend Closed
          reqStaffing = 0;
        }

        query.run(`
          INSERT INTO operating_schedules (
            brand_process_id, day_of_week, day_name, is_open, open_time, close_time, required_staffing
          )
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
          bpId, 
          day, 
          dayNames[day], 
          isOpen, 
          isOpen ? '09:00' : null, 
          isOpen ? '18:00' : null, 
          reqStaffing
        ]);
      }
    }

    console.log('[Seed] Seeding Calendar Public Holidays...');
    query.run(`
      INSERT INTO calendar_holidays (brand_id, name, holiday_date, is_closed, description)
      VALUES 
        (NULL, 'Diwali Festival Holiday', '2026-11-12', 1, 'National gazetted public holiday celebration'),
        (NULL, 'Guru Nanak Jayanti', '2026-11-24', 1, 'Public observance holiday'),
        (NULL, 'National Thanksgiving Holiday', '2026-11-26', 1, 'Corporate observed public holiday')
    `);

    console.log('[Seed] Seeding Leave Policies...');
    const leavePolicies = [
      { type: 'CASUAL', name: 'Casual Leave (CL)', allowance: 12.0, is_paid: 1, carry: 0, desc: 'Short-notice personal leave' },
      { type: 'SICK', name: 'Sick Leave (SL)', allowance: 10.0, is_paid: 1, carry: 0, desc: 'Medical and health recuperation' },
      { type: 'EARNED', name: 'Earned / Annual Leave (EL)', allowance: 15.0, is_paid: 1, carry: 5, desc: 'Planned vacation and annual rest' },
      { type: 'UNPAID', name: 'Leave Without Pay (LWP)', allowance: 30.0, is_paid: 0, carry: 0, desc: 'Extended absence without pay' },
      { type: 'COMP_OFF', name: 'Compensatory Off', allowance: 10.0, is_paid: 1, carry: 0, desc: 'In lieu of approved weekend or holiday overtime' }
    ];

    for (const p of leavePolicies) {
      query.run(`
        INSERT INTO leave_policies (leave_type, name, annual_allowance, is_paid, carry_forward_max, requires_approval, description)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `, [p.type, p.name, p.allowance, p.is_paid, p.carry, p.desc]);
    }

    query.exec('COMMIT;');
    console.log('[Seed] Complete! Successfully seeded 1 Admin, 3 Pods, 3 Brands, 4 Processes, and Operating Schedules.');
  } catch (error) {
    query.exec('ROLLBACK;');
    console.error('[Seed Error] Transaction rolled back:', error);
    throw error;
  }
}

// Run direct execution if called as CLI script
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seedDatabase();
}
