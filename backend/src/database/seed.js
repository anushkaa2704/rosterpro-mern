import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../config/mongodb.js';
import {
  User,
  Pod,
  PodMembership,
  Brand,
  Process,
  BrandProcess,
  OperatingSchedule,
  EmployeeAssignment,
  CalendarHoliday,
  WeeklyOff,
  LeavePolicy,
  EmployeeLeaveBalance,
  LeaveRequest,
  DAY_NAMES
} from '../models/index.js';

/**
 * Legacy SQLite startup hook kept as a safe no-op during phased migration.
 * Run `npm --prefix backend run seed` to populate MongoDB.
 */
export function seedDatabase() {
  console.log('[Seed] Legacy SQLite auto-seed skipped. Run `npm --prefix backend run seed` to seed MongoDB.');
}

async function upsertUser({ email, password, ...fields }) {
  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);

  return User.findOneAndUpdate(
    { email: normalizedEmail },
    {
      $set: {
        ...fields,
        email: normalizedEmail,
        passwordHash,
        isActive: true,
        status: 'ACTIVE'
      }
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
}

/**
 * Idempotent MongoDB Seeder (safe to run repeatedly)
 */
export async function seedMongoDB() {
  const connected = await connectDB();
  if (!connected) {
    throw new Error('MongoDB is not connected. Set a valid MONGODB_URI in backend/.env before running seed.');
  }

  console.log('[Seed] Seeding demo users with bcrypt-hashed passwords...');
  const adminUser = await upsertUser({
    employeeId: 'EMP-0001',
    name: 'Sarah Jenkins',
    email: 'admin@rosterpro.com',
    password: 'AdminPassword123!',
    role: 'ADMIN',
    phone: '+1-555-0100',
    designation: 'Operations Director',
    department: 'Operations Management',
    employmentType: 'FULL_TIME',
    joiningDate: new Date('2024-01-15'),
    workLocation: 'Headquarters (Mumbai)',
    adminNotes: 'Master admin with system-wide authorization',
    isLead: false
  });

  const priyaLead = await upsertUser({
    employeeId: 'EMP-0002',
    name: 'Priya Sharma',
    email: 'priya.lead@rosterpro.com',
    password: 'PodLead123!',
    role: 'POD_LEAD',
    phone: '+91-98200-00102',
    designation: 'Pod Lead / Supervisor',
    department: 'Operations',
    employmentType: 'FULL_TIME',
    joiningDate: new Date('2024-03-01'),
    workLocation: 'Headquarters (Mumbai)',
    isLead: true
  });

  const rohanEmp = await upsertUser({
    employeeId: 'EMP-0003',
    name: 'Rohan Mehta',
    email: 'rohan.mehta@rosterpro.com',
    password: 'Employee123!',
    role: 'EMPLOYEE',
    phone: '+91-98200-00103',
    designation: 'Customer Experience Specialist',
    department: 'Operations',
    employmentType: 'FULL_TIME',
    joiningDate: new Date('2024-06-10'),
    workLocation: 'Headquarters / Hybrid',
    isLead: false
  });

  const ananyaEmp = await upsertUser({
    employeeId: 'EMP-0004',
    name: 'Ananya Verma',
    email: 'ananya.verma@rosterpro.com',
    password: 'Employee123!',
    role: 'EMPLOYEE',
    phone: '+91-98200-00104',
    designation: 'Customer Experience Specialist',
    department: 'Operations',
    employmentType: 'FULL_TIME',
    joiningDate: new Date('2024-07-01'),
    workLocation: 'Headquarters / Hybrid',
    isLead: false
  });

  const vikramEmp = await upsertUser({
    employeeId: 'EMP-0005',
    name: 'Vikram Nair',
    email: 'vikram.nair@rosterpro.com',
    password: 'Employee123!',
    role: 'EMPLOYEE',
    phone: '+91-98200-00105',
    designation: 'Logistics & Retention Specialist',
    department: 'Operations',
    employmentType: 'FULL_TIME',
    joiningDate: new Date('2024-08-15'),
    workLocation: 'Headquarters / Hybrid',
    isLead: false
  });

  console.log('[Seed] Seeding 3 Operational Pods...');
  const podDefs = [
    {
      name: 'Pod Alpha - Omnichannel',
      code: 'POD-ALPHA',
      description: 'Dedicated to high-velocity omnichannel D2C consumer brands',
      leadId: priyaLead._id
    },
    {
      name: 'Pod Beta - Apparel & Lifestyle',
      code: 'POD-BETA',
      description: 'Specializing in fast-fashion, accessories and lifestyle support queues',
      leadId: null
    },
    {
      name: 'Pod Gamma - Health & Wellness',
      code: 'POD-GAMMA',
      description: 'Managing customer retention and fulfillment for wellness & nutrition brands',
      leadId: null
    }
  ];

  const podsByCode = new Map();
  for (const podDef of podDefs) {
    const pod = await Pod.findOneAndUpdate(
      { code: podDef.code },
      { $set: podDef },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    podsByCode.set(pod.code, pod);
  }

  const podAlpha = podsByCode.get('POD-ALPHA');
  const podBeta = podsByCode.get('POD-BETA');
  await User.updateOne({ _id: priyaLead._id }, { $set: { podId: podAlpha._id, isLead: true } });
  await User.updateOne({ _id: rohanEmp._id }, { $set: { podId: podAlpha._id, isLead: false } });
  await User.updateOne({ _id: ananyaEmp._id }, { $set: { podId: podAlpha._id, isLead: false } });
  await User.updateOne({ _id: vikramEmp._id }, { $set: { podId: podBeta._id, isLead: false } });

  await PodMembership.findOneAndUpdate(
    { podId: podAlpha._id, userId: priyaLead._id },
    { $set: { isLead: true } },
    { upsert: true, returnDocument: 'after' }
  );
  await PodMembership.findOneAndUpdate(
    { podId: podAlpha._id, userId: rohanEmp._id },
    { $set: { isLead: false } },
    { upsert: true, returnDocument: 'after' }
  );
  await PodMembership.findOneAndUpdate(
    { podId: podAlpha._id, userId: ananyaEmp._id },
    { $set: { isLead: false } },
    { upsert: true, returnDocument: 'after' }
  );
  await PodMembership.findOneAndUpdate(
    { podId: podBeta._id, userId: vikramEmp._id },
    { $set: { isLead: false } },
    { upsert: true, returnDocument: 'after' }
  );

  console.log('[Seed] Seeding 4 Operational Processes...');
  const processDefs = [
    {
      name: 'Customer Support',
      code: 'CS',
      priority: 'HIGH',
      description: 'Inbound omnichannel chat, ticket resolution, order inquiries',
      status: 'ACTIVE'
    },
    {
      name: 'Abandoned Cart Conversion',
      code: 'ACC',
      priority: 'CRITICAL',
      description: 'Real-time outbound WhatsApp and call recovery for dropped carts',
      status: 'ACTIVE'
    },
    {
      name: 'Customer Retention',
      code: 'RETENTION',
      priority: 'HIGH',
      description: 'Proactive churn mitigation, loyalty rewards and satisfaction surveys',
      status: 'ACTIVE'
    },
    {
      name: 'Non-Delivery Reports',
      code: 'NDR',
      priority: 'CRITICAL',
      description: 'Courier logistics exception handling and address re-validation',
      status: 'ACTIVE'
    }
  ];

  const processesByCode = new Map();
  for (const procDef of processDefs) {
    const proc = await Process.findOneAndUpdate(
      { code: procDef.code },
      { $set: procDef },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    processesByCode.set(proc.code, proc);
  }

  console.log('[Seed] Seeding 3 Core D2C Brands...');
  const brandDefs = [
    {
      name: 'AuraStyle Fashion',
      code: 'AURA',
      operatingCalendar: '365_DAYS',
      allocationType: 'DEDICATED',
      slaTarget: 100.0,
      description: '365-day high-volume apparel line requiring continuous coverage',
      contactEmail: 'support@aurastyle.com',
      contactPhone: '+91-22-6800-1001',
      status: 'ACTIVE'
    },
    {
      name: 'GlowSkin Organics',
      code: 'GLOW',
      operatingCalendar: 'EXCEPT_SUNDAYS',
      allocationType: 'SHARED',
      slaTarget: 99.5,
      description: 'Skincare and cosmetics brand operating Monday through Saturday (Closed Sundays)',
      contactEmail: 'ops@glowskin.in',
      contactPhone: '+91-22-6800-1002',
      status: 'ACTIVE'
    },
    {
      name: 'UrbanKicks D2C',
      code: 'URBAN',
      operatingCalendar: 'EXCEPT_HOLIDAYS',
      allocationType: 'DEDICATED',
      slaTarget: 100.0,
      description: 'Footwear and activewear brand running Monday to Saturday (Public Holidays Closed)',
      contactEmail: 'hello@urbankicks.co',
      contactPhone: '+91-22-6800-1003',
      status: 'ACTIVE'
    }
  ];

  const brandsByCode = new Map();
  for (const brandDef of brandDefs) {
    const brand = await Brand.findOneAndUpdate(
      { code: brandDef.code },
      { $set: brandDef },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    brandsByCode.set(brand.code, brand);
  }

  console.log('[Seed] Seeding Brand-Process mappings & 7-day Operating Schedules...');
  const bpConfigs = [
    { brand: 'AURA', proc: 'CS', cal: '365_DAYS', hours: '08:00 - 23:30', min: 2, target: 3, max: 5, cont: true, notes: 'Continuous daily customer chat & voice queue' },
    { brand: 'AURA', proc: 'ACC', cal: 'MON_TO_SAT', hours: '09:00 - 20:00', min: 1, target: 2, max: 3, cont: false, notes: 'Cart recovery outbound calls except Sundays' },
    { brand: 'AURA', proc: 'RETENTION', cal: 'MON_TO_FRI', hours: '09:00 - 18:00', min: 1, target: 1, max: 2, cont: false, notes: 'VIP loyalty retention queue weekdays only' },
    { brand: 'AURA', proc: 'NDR', cal: 'MON_TO_SAT', hours: '09:00 - 19:00', min: 1, target: 2, max: 3, cont: false, notes: 'Courier exception resolution desk' },

    { brand: 'GLOW', proc: 'CS', cal: 'MON_TO_SAT', hours: '09:00 - 19:00', min: 1, target: 2, max: 3, cont: false, notes: 'Closed on Sundays by client policy' },
    { brand: 'GLOW', proc: 'ACC', cal: 'MON_TO_SAT', hours: '10:00 - 19:00', min: 1, target: 1, max: 2, cont: false, notes: 'Monday to Saturday outbound desk' },
    { brand: 'GLOW', proc: 'RETENTION', cal: 'MON_TO_FRI', hours: '09:00 - 18:00', min: 1, target: 1, max: 2, cont: false, notes: 'Weekdays customer feedback desk' },
    { brand: 'GLOW', proc: 'NDR', cal: 'MON_TO_SAT', hours: '10:00 - 19:00', min: 1, target: 1, max: 2, cont: false, notes: 'Warehouse delivery coordination' },

    { brand: 'URBAN', proc: 'CS', cal: 'MON_TO_SAT', hours: '08:00 - 22:00', min: 1, target: 2, max: 4, cont: false, notes: 'Active Mon-Sat for sneaker drops' },
    { brand: 'URBAN', proc: 'ACC', cal: 'MON_TO_SAT', hours: '09:00 - 21:00', min: 1, target: 2, max: 3, cont: false, notes: 'Weekend cart followups' },
    { brand: 'URBAN', proc: 'RETENTION', cal: 'MON_TO_SAT', hours: '10:00 - 18:00', min: 1, target: 1, max: 2, cont: false, notes: 'Return & replacement concierge' },
    { brand: 'URBAN', proc: 'NDR', cal: 'MON_TO_SAT', hours: '09:00 - 19:00', min: 1, target: 2, max: 3, cont: false, notes: 'Fast logistics delivery exceptions' }
  ];

  let scheduleCount = 0;
  for (const cfg of bpConfigs) {
    const brand = brandsByCode.get(cfg.brand);
    const proc = processesByCode.get(cfg.proc);

    const bp = await BrandProcess.findOneAndUpdate(
      { brandId: brand._id, processId: proc._id },
      {
        $set: {
          operatingHours: cfg.hours,
          status: 'ACTIVE',
          minStaffing: cfg.min,
          targetStaffing: cfg.target,
          maxStaffing: cfg.max,
          continuousCoverage: cfg.cont,
          calendarType: cfg.cal,
          notes: cfg.notes
        }
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    for (let day = 0; day <= 6; day++) {
      let isOpen = true;
      let requiredStaffing = cfg.min;

      if (cfg.cal === 'MON_TO_SAT' && day === 0) {
        isOpen = false;
        requiredStaffing = 0;
      } else if (cfg.cal === 'MON_TO_FRI' && (day === 0 || day === 6)) {
        isOpen = false;
        requiredStaffing = 0;
      }

      await OperatingSchedule.findOneAndUpdate(
        { brandProcessId: bp._id, dayOfWeek: day },
        {
          $set: {
            dayName: DAY_NAMES[day],
            isOpen,
            openTime: isOpen ? '09:00' : null,
            closeTime: isOpen ? '18:00' : null,
            requiredStaffing
          }
        },
        { upsert: true, returnDocument: 'after' }
      );
      scheduleCount++;
    }
  }

  console.log('[Seed] Seeding Employee Assignments & Weekly Offs for demo specialists...');
  const aura = brandsByCode.get('AURA');
  const glow = brandsByCode.get('GLOW');
  const urban = brandsByCode.get('URBAN');
  const cs = processesByCode.get('CS');
  const acc = processesByCode.get('ACC');
  const ndr = processesByCode.get('NDR');

  const assignmentDefs = [
    { userId: rohanEmp._id, brandId: aura._id, processId: cs._id, assignmentType: 'DEDICATED', isPrimary: true, startDate: '2024-06-10' },
    { userId: rohanEmp._id, brandId: glow._id, processId: acc._id, assignmentType: 'SHARED', isPrimary: false, startDate: '2024-06-10' },
    { userId: ananyaEmp._id, brandId: aura._id, processId: cs._id, assignmentType: 'DEDICATED', isPrimary: true, startDate: '2024-07-01' },
    { userId: ananyaEmp._id, brandId: glow._id, processId: cs._id, assignmentType: 'SHARED', isPrimary: false, startDate: '2024-07-01' },
    { userId: vikramEmp._id, brandId: urban._id, processId: ndr._id, assignmentType: 'DEDICATED', isPrimary: true, startDate: '2024-08-15' },
    { userId: vikramEmp._id, brandId: aura._id, processId: acc._id, assignmentType: 'SHARED', isPrimary: false, startDate: '2024-08-15' }
  ];
  for (const a of assignmentDefs) {
    await EmployeeAssignment.findOneAndUpdate(
      { userId: a.userId, brandId: a.brandId, processId: a.processId },
      {
        $set: {
          assignmentType: a.assignmentType,
          isPrimary: a.isPrimary,
          startDate: a.startDate,
          status: 'ACTIVE'
        }
      },
      { upsert: true, returnDocument: 'after' }
    );
  }

  // Staggered weekly offs (creates realistic AuraStyle CS coverage gaps on Sun/Tue/Wed)
  const weeklyOffDefs = [
    { userId: rohanEmp._id, dayOfWeek: 0, dayName: 'SUNDAY', notes: 'Fixed Sunday weekly off' },
    { userId: ananyaEmp._id, dayOfWeek: 2, dayName: 'TUESDAY', notes: 'Fixed Tuesday weekly off' },
    { userId: vikramEmp._id, dayOfWeek: 3, dayName: 'WEDNESDAY', notes: 'Fixed Wednesday weekly off' }
  ];
  for (const w of weeklyOffDefs) {
    await WeeklyOff.findOneAndUpdate(
      { userId: w.userId, offType: 'FIXED', dayOfWeek: w.dayOfWeek },
      {
        $set: {
          dayName: w.dayName,
          effectiveFrom: '2024-01-01',
          effectiveTo: null,
          isActive: true,
          notes: w.notes
        }
      },
      { upsert: true, returnDocument: 'after' }
    );
  }

  console.log('[Seed] Seeding Calendar Public Holidays...');
  const holidays = [
    {
      name: 'Diwali Festival Holiday',
      holidayDate: '2026-11-12',
      isClosed: true,
      description: 'National gazetted public holiday celebration'
    },
    {
      name: 'Guru Nanak Jayanti',
      holidayDate: '2026-11-24',
      isClosed: true,
      description: 'Public observance holiday'
    },
    {
      name: 'National Thanksgiving Holiday',
      holidayDate: '2026-11-26',
      isClosed: true,
      description: 'Corporate observed public holiday'
    }
  ];
  for (const h of holidays) {
    await CalendarHoliday.findOneAndUpdate(
      { name: h.name, holidayDate: h.holidayDate, brandId: null, brandProcessId: null },
      { $set: h },
      { upsert: true, returnDocument: 'after' }
    );
  }

  console.log('[Seed] Seeding Leave Policies, Balances & Sample Leave Requests...');
  const policyDefs = [
    { leaveType: 'CASUAL', name: 'Casual Leave (CL)', annualAllowance: 12.0, isPaid: true, carryForwardMax: 0, requiresApproval: true, description: 'Short-notice personal leave' },
    { leaveType: 'SICK', name: 'Sick Leave (SL)', annualAllowance: 10.0, isPaid: true, carryForwardMax: 0, requiresApproval: true, description: 'Medical and health recuperation' },
    { leaveType: 'EARNED', name: 'Earned / Annual Leave (EL)', annualAllowance: 15.0, isPaid: true, carryForwardMax: 5, requiresApproval: true, description: 'Planned vacation and annual rest' },
    { leaveType: 'UNPAID', name: 'Leave Without Pay (LWP)', annualAllowance: 30.0, isPaid: false, carryForwardMax: 0, requiresApproval: true, description: 'Extended absence without pay' },
    { leaveType: 'COMP_OFF', name: 'Compensatory Off', annualAllowance: 10.0, isPaid: true, carryForwardMax: 0, requiresApproval: true, description: 'In lieu of approved weekend or holiday overtime' }
  ];
  for (const p of policyDefs) {
    await LeavePolicy.findOneAndUpdate(
      { leaveType: p.leaveType },
      { $set: p },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
  }

  const demoEmployees = [rohanEmp, ananyaEmp, vikramEmp];
  for (const emp of demoEmployees) {
    for (const p of policyDefs) {
      await EmployeeLeaveBalance.findOneAndUpdate(
        { userId: emp._id, leaveType: p.leaveType, year: 2026 },
        {
          $setOnInsert: {
            allocatedDays: p.annualAllowance,
            usedDays: 0,
            pendingDays: 0,
            remainingDays: p.annualAllowance
          }
        },
        { upsert: true, returnDocument: 'after' }
      );
    }
  }

  // 1 Approved leave (Rohan: Nov 18–19, 2026) — affects Nov 2026 roster eligibility
  await LeaveRequest.findOneAndUpdate(
    { userId: rohanEmp._id, startDate: '2026-11-18', endDate: '2026-11-19' },
    {
      $setOnInsert: {
        leaveType: 'CASUAL',
        durationDays: 2,
        isHalfDay: false,
        halfDayPeriod: null,
        reason: 'Family function out of town',
        status: 'APPROVED',
        approverId: adminUser._id,
        reviewedBy: adminUser._id,
        approvalComments: 'Approved — covered by Ananya',
        reviewNotes: 'Approved — covered by Ananya',
        reviewedAt: new Date('2026-11-01T10:00:00Z')
      }
    },
    { upsert: true, returnDocument: 'after' }
  );

  // 1 Pending leave (Ananya: Nov 25, 2026) — ready for approval/rejection testing
  await LeaveRequest.findOneAndUpdate(
    { userId: ananyaEmp._id, startDate: '2026-11-25', endDate: '2026-11-25' },
    {
      $setOnInsert: {
        leaveType: 'SICK',
        durationDays: 1,
        isHalfDay: false,
        halfDayPeriod: null,
        reason: 'Dental appointment and recovery',
        status: 'PENDING',
        podLeadRecommendation: 'APPROVE'
      }
    },
    { upsert: true, returnDocument: 'after' }
  );

  console.log(
    `[Seed] Complete! Seeded 5 demo users (${adminUser.email}, ${priyaLead.email}, ${rohanEmp.email}, ${ananyaEmp.email}, ${vikramEmp.email}), ` +
      `3 pods, 4 processes, 3 brands, ${bpConfigs.length} brand-processes, ${scheduleCount} schedules, ` +
      `${assignmentDefs.length} assignments, ${weeklyOffDefs.length} weekly offs, ${holidays.length} holidays, ` +
      `${policyDefs.length} leave policies, and 2 sample leave requests.`
  );
}

// Run directly when executed from CLI: `node src/database/seed.js`
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seedMongoDB()
    .catch((err) => {
      console.error('[Seed Error]', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    });
}
