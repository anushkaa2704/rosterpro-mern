-- RosterPro Relational Database Schema
-- SQLite3 with Foreign Key Enforcement & Relational Integrity

PRAGMA foreign_keys = ON;

-- 1. Roles Table
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  description TEXT
);

-- 2. Users Table (Core Identity & Employee Profile)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id TEXT UNIQUE,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role_id INTEGER NOT NULL REFERENCES roles(id),
  phone TEXT,
  avatar_url TEXT,
  designation TEXT DEFAULT 'Customer Experience Specialist',
  department TEXT DEFAULT 'Operations',
  employment_type TEXT DEFAULT 'FULL_TIME', -- 'FULL_TIME', 'PART_TIME', 'CONTRACT'
  status TEXT DEFAULT 'ACTIVE',             -- 'ACTIVE', 'INACTIVE', 'ON_LEAVE'
  joining_date DATE DEFAULT (DATE('now')),
  work_location TEXT DEFAULT 'Headquarters / Hybrid',
  admin_notes TEXT,
  is_active INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. Pods Table
CREATE TABLE IF NOT EXISTS pods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  code TEXT UNIQUE NOT NULL,
  description TEXT,
  lead_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 4. Pod Memberships Table (Relates Employees to Pods)
CREATE TABLE IF NOT EXISTS pod_memberships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pod_id INTEGER NOT NULL REFERENCES pods(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_lead INTEGER DEFAULT 0,
  joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(pod_id, user_id)
);

-- 5. Brands Table
CREATE TABLE IF NOT EXISTS brands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  code TEXT UNIQUE NOT NULL,
  operating_calendar TEXT NOT NULL DEFAULT '365_DAYS', -- '365_DAYS', 'EXCEPT_SUNDAYS', 'EXCEPT_HOLIDAYS', 'MON_TO_FRI'
  allocation_type TEXT NOT NULL DEFAULT 'DEDICATED',   -- 'DEDICATED', 'SHARED'
  sla_target REAL DEFAULT 100.0,
  description TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  status TEXT DEFAULT 'ACTIVE', -- 'ACTIVE', 'INACTIVE'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 6. Processes Table (CS, ACC, Retention, NDR, etc.)
CREATE TABLE IF NOT EXISTS processes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  code TEXT UNIQUE NOT NULL, -- 'CS', 'ACC', 'RETENTION', 'NDR'
  priority TEXT DEFAULT 'MEDIUM',
  description TEXT,
  status TEXT DEFAULT 'ACTIVE', -- 'ACTIVE', 'INACTIVE'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 7. Brand-Process Bridge & Specific Configuration
CREATE TABLE IF NOT EXISTS brand_processes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  process_id INTEGER NOT NULL REFERENCES processes(id) ON DELETE CASCADE,
  operating_hours TEXT DEFAULT '09:00 - 18:00',
  status TEXT DEFAULT 'ACTIVE', -- 'ACTIVE', 'INACTIVE'
  min_staffing INTEGER DEFAULT 1,
  target_staffing INTEGER DEFAULT 2,
  max_staffing INTEGER,
  continuous_coverage INTEGER DEFAULT 0, -- 1 = 24x7 / continuous, 0 = standard
  calendar_type TEXT DEFAULT 'CUSTOM',   -- '365_DAYS', 'MON_TO_SAT', 'MON_TO_FRI', 'CUSTOM'
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(brand_id, process_id)
);

-- 8. Granular Operating Schedules (Weekly Days 0=Sun .. 6=Sat per Brand-Process)
CREATE TABLE IF NOT EXISTS operating_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_process_id INTEGER NOT NULL REFERENCES brand_processes(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL, -- 0 = Sunday, 1 = Monday, 2 = Tuesday, 3 = Wednesday, 4 = Thursday, 5 = Friday, 6 = Saturday
  day_name TEXT NOT NULL,       -- 'SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'
  is_open INTEGER NOT NULL DEFAULT 1, -- 1 = Open, 0 = Closed
  open_time TEXT DEFAULT '09:00',
  close_time TEXT DEFAULT '18:00',
  required_staffing INTEGER DEFAULT 1,
  UNIQUE(brand_process_id, day_of_week)
);

-- 9. Calendar Public Holidays
CREATE TABLE IF NOT EXISTS calendar_holidays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_process_id INTEGER REFERENCES brand_processes(id) ON DELETE CASCADE,
  brand_id INTEGER REFERENCES brands(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  holiday_date DATE NOT NULL,
  is_closed INTEGER DEFAULT 1, -- 1 = Closed, 0 = Special Operating Schedule
  open_time TEXT,
  close_time TEXT,
  required_staffing INTEGER DEFAULT 0,
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 10. Special Operating Days / Date Overrides
CREATE TABLE IF NOT EXISTS calendar_date_overrides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_process_id INTEGER NOT NULL REFERENCES brand_processes(id) ON DELETE CASCADE,
  override_date DATE NOT NULL,
  override_type TEXT NOT NULL, -- 'WORKING_SUNDAY', 'TEMPORARY_CLOSURE', 'EXTENDED_HOURS', 'REDUCED_STAFFING', 'SPECIAL_EVENT'
  is_open INTEGER NOT NULL,    -- 1 = Open, 0 = Closed
  open_time TEXT,
  close_time TEXT,
  required_staffing INTEGER,
  reason TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(brand_process_id, override_date)
);

-- 11. Employee Brand & Process Assignments
CREATE TABLE IF NOT EXISTS employee_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  process_id INTEGER NOT NULL REFERENCES processes(id) ON DELETE CASCADE,
  assignment_type TEXT DEFAULT 'DEDICATED', -- 'DEDICATED' or 'SHARED'
  is_primary INTEGER DEFAULT 1,             -- 1 = Primary, 0 = Secondary
  start_date DATE,
  end_date DATE,
  status TEXT DEFAULT 'ACTIVE',             -- 'ACTIVE', 'INACTIVE'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 12. Leave Policies Table (Phase 4)
CREATE TABLE IF NOT EXISTS leave_policies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  leave_type TEXT UNIQUE NOT NULL, -- 'CASUAL', 'SICK', 'EARNED', 'UNPAID', 'MATERNITY', 'PATERNITY', 'BEREAVEMENT'
  name TEXT NOT NULL,
  annual_allowance REAL NOT NULL DEFAULT 12.0,
  is_paid INTEGER DEFAULT 1,
  carry_forward_max REAL DEFAULT 0,
  requires_approval INTEGER DEFAULT 1,
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 13. Employee Leave Balances Table (Phase 4)
CREATE TABLE IF NOT EXISTS employee_leave_balances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL,
  year INTEGER NOT NULL,
  allocated_days REAL NOT NULL DEFAULT 12.0,
  used_days REAL NOT NULL DEFAULT 0.0,
  pending_days REAL NOT NULL DEFAULT 0.0,
  remaining_days REAL NOT NULL DEFAULT 12.0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, leave_type, year)
);

-- 14. Employee Weekly Off Configurations (Phase 4)
CREATE TABLE IF NOT EXISTS employee_weekly_offs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  off_type TEXT NOT NULL DEFAULT 'FIXED', -- 'FIXED', 'MULTIPLE_FIXED', 'ROTATIONAL', 'CUSTOM'
  day_of_week INTEGER,                   -- 0=Sun..6=Sat (for fixed off days)
  day_name TEXT,                         -- 'SUNDAY', 'MONDAY', etc.
  pattern TEXT,                          -- 'WEEKEND', 'ROTATING_CYCLE', 'CUSTOM'
  effective_from DATE NOT NULL,
  effective_to DATE,
  is_active INTEGER DEFAULT 1,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 15. Leave Requests Table (Extended for Phase 4)
CREATE TABLE IF NOT EXISTS leave_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL,              -- 'CASUAL', 'SICK', 'EARNED', 'UNPAID', 'COMP_OFF'
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  duration_days REAL NOT NULL DEFAULT 1.0,
  is_half_day INTEGER DEFAULT 0,         -- 1 = half day, 0 = full day
  half_day_period TEXT,                  -- 'FIRST_HALF', 'SECOND_HALF', null
  reason TEXT NOT NULL,
  status TEXT DEFAULT 'PENDING',         -- 'PENDING', 'RECOMMENDED', 'APPROVED', 'REJECTED', 'CANCELLED'
  pod_lead_recommendation TEXT,          -- 'APPROVE', 'REJECT', null
  approver_id INTEGER REFERENCES users(id),
  approval_comments TEXT,
  reviewed_by INTEGER REFERENCES users(id),
  review_notes TEXT,
  reviewed_at DATETIME,
  cancelled_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 16. Compensatory Off Earnings Table (Phase 4)
CREATE TABLE IF NOT EXISTS compoff_earnings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  worked_date DATE NOT NULL,
  days_earned REAL NOT NULL DEFAULT 1.0,
  reason TEXT NOT NULL,
  brand_id INTEGER REFERENCES brands(id),
  status TEXT DEFAULT 'PENDING',         -- 'PENDING', 'APPROVED', 'REJECTED'
  approved_by INTEGER REFERENCES users(id),
  approval_comments TEXT,
  approved_at DATETIME,
  expiry_date DATE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 17. Compensatory Off Usages Table (Phase 4)
CREATE TABLE IF NOT EXISTS compoff_usages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  compoff_earning_id INTEGER REFERENCES compoff_earnings(id),
  requested_date DATE NOT NULL,
  days_used REAL NOT NULL DEFAULT 1.0,
  reason TEXT,
  status TEXT DEFAULT 'PENDING',         -- 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'
  approved_by INTEGER REFERENCES users(id),
  approval_comments TEXT,
  approved_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 18. Employee Availability Restrictions & Preferences (Phase 4)
CREATE TABLE IF NOT EXISTS availability_restrictions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restriction_type TEXT NOT NULL,        -- 'UNAVAILABLE_DATE', 'TIME_RESTRICTION', 'MEDICAL', 'TRAINING'
  start_date DATE NOT NULL,
  end_date DATE,
  start_time TEXT,
  end_time TEXT,
  description TEXT NOT NULL,
  is_active INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 19. Availability Records Cache / Override Table
CREATE TABLE IF NOT EXISTS availability_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  status TEXT NOT NULL,                  -- 'AVAILABLE', 'WEEKLY_OFF', 'APPROVED_LEAVE', 'COMP_OFF', 'UNAVAILABLE', 'RESTRICTED'
  shift_preference TEXT DEFAULT 'ANY',   -- 'MORNING', 'AFTERNOON', 'NIGHT', 'ANY'
  notes TEXT,
  UNIQUE(user_id, date)
);

-- 20. Monthly Roster Schedules Table
CREATE TABLE IF NOT EXISTS roster_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month TEXT NOT NULL, -- '2026-11'
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pod_id INTEGER NOT NULL REFERENCES pods(id),
  brand_id INTEGER NOT NULL REFERENCES brands(id),
  process_id INTEGER NOT NULL REFERENCES processes(id),
  date DATE NOT NULL,
  shift_type TEXT NOT NULL, -- 'MORNING', 'AFTERNOON', 'NIGHT', 'WEEKLY_OFF', 'LEAVE'
  status TEXT DEFAULT 'PUBLISHED', -- 'DRAFT', 'PUBLISHED'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 21. Roster Change Requests Table
CREATE TABLE IF NOT EXISTS roster_change_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pod_id INTEGER NOT NULL REFERENCES pods(id),
  requested_by INTEGER NOT NULL REFERENCES users(id),
  target_user_id INTEGER NOT NULL REFERENCES users(id),
  date DATE NOT NULL,
  current_shift TEXT NOT NULL,
  proposed_shift TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT DEFAULT 'PENDING', -- 'PENDING', 'APPROVED', 'REJECTED'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 22. Audit Logs Table
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT,
  previous_value TEXT,
  new_value TEXT,
  reason TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 17. Rosters Table (Phase 5)
CREATE TABLE IF NOT EXISTS rosters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  month TEXT NOT NULL,          -- e.g. '2026-11'
  year INTEGER NOT NULL,        -- e.g. 2026
  scope TEXT NOT NULL DEFAULT 'ORGANIZATION', -- 'ORGANIZATION', 'POD', 'BRAND', 'PROCESS'
  scope_id INTEGER,             -- ID of pod, brand, or process if scoped
  status TEXT NOT NULL DEFAULT 'DRAFT', -- 'DRAFT', 'VALIDATED', 'PUBLISHED', 'SUPERSEDED'
  current_version INTEGER NOT NULL DEFAULT 1,
  generated_by INTEGER NOT NULL REFERENCES users(id),
  published_by INTEGER REFERENCES users(id),
  published_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 19. Roster Versions Table (Phase 5)
CREATE TABLE IF NOT EXISTS roster_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  roster_id INTEGER NOT NULL REFERENCES rosters(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT', -- 'DRAFT', 'VALIDATED', 'PUBLISHED', 'SUPERSEDED'
  summary_json TEXT,
  change_summary TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(roster_id, version_number)
);

-- 20. Roster Assignments Table (Phase 5)
CREATE TABLE IF NOT EXISTS roster_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  roster_id INTEGER NOT NULL REFERENCES rosters(id) ON DELETE CASCADE,
  roster_version_id INTEGER NOT NULL REFERENCES roster_versions(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  process_id INTEGER NOT NULL REFERENCES processes(id) ON DELETE CASCADE,
  pod_id INTEGER REFERENCES pods(id),
  date DATE NOT NULL,
  shift_type TEXT DEFAULT 'GENERAL', -- 'MORNING', 'AFTERNOON', 'NIGHT', 'GENERAL'
  start_time TEXT DEFAULT '09:00',
  end_time TEXT DEFAULT '18:00',
  source TEXT DEFAULT 'AUTO',        -- 'AUTO', 'MANUAL_ADD', 'MANUAL_SWAP'
  status TEXT DEFAULT 'ASSIGNED',    -- 'ASSIGNED', 'MODIFIED', 'CANCELLED'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(roster_version_id, user_id, date)
);

-- 20. Roster Coverage Gaps Table (Phase 5)
CREATE TABLE IF NOT EXISTS roster_coverage_gaps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  roster_id INTEGER NOT NULL REFERENCES rosters(id) ON DELETE CASCADE,
  roster_version_id INTEGER NOT NULL REFERENCES roster_versions(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  brand_id INTEGER NOT NULL REFERENCES brands(id),
  process_id INTEGER NOT NULL REFERENCES processes(id),
  required_staffing INTEGER NOT NULL,
  assigned_staffing INTEGER NOT NULL,
  shortage INTEGER NOT NULL,
  reason TEXT,
  recommendation TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 23. Roster Conflicts Table (Phase 5 & 6)
CREATE TABLE IF NOT EXISTS roster_conflicts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  roster_id INTEGER NOT NULL REFERENCES rosters(id) ON DELETE CASCADE,
  roster_version_id INTEGER NOT NULL REFERENCES roster_versions(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  user_id INTEGER REFERENCES users(id),
  brand_id INTEGER REFERENCES brands(id),
  process_id INTEGER REFERENCES processes(id),
  conflict_type TEXT NOT NULL, -- 'LEAVE_OVERLAP', 'WEEKLY_OFF_OVERLAP', 'COMPOFF_OVERLAP', 'DOUBLE_BOOKING', 'INACTIVE_USER', 'INVALID_ASSIGNMENT', 'CLOSED_DAY_ASSIGNMENT', 'UNDERSTAFFED'
  severity TEXT NOT NULL,      -- 'CRITICAL', 'WARNING', 'SUGGESTION'
  description TEXT NOT NULL,
  suggested_resolution TEXT,
  status TEXT DEFAULT 'OPEN',  -- 'OPEN', 'RESOLVED', 'DISMISSED'
  resolved_at DATETIME,
  resolved_by INTEGER REFERENCES users(id),
  resolution_notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 24. Roster Generation Runs (Phase 5)
CREATE TABLE IF NOT EXISTS roster_generation_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  roster_id INTEGER REFERENCES rosters(id) ON DELETE SET NULL,
  triggered_by INTEGER NOT NULL REFERENCES users(id),
  month TEXT NOT NULL,
  scope TEXT NOT NULL,
  scope_id INTEGER,
  execution_time_ms INTEGER,
  input_metrics_json TEXT,
  status TEXT NOT NULL, -- 'SUCCESS', 'FAILED'
  error_log TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 25. Roster Publication History (Phase 5)
CREATE TABLE IF NOT EXISTS roster_publication_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  roster_id INTEGER NOT NULL REFERENCES rosters(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  published_by INTEGER NOT NULL REFERENCES users(id),
  published_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  notes TEXT
);

-- 21. Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  role TEXT,
  pod_id INTEGER REFERENCES pods(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  is_read INTEGER DEFAULT 0,
  metadata_json TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for Query Performance and Relational Integrity
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_employee_id ON users(employee_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_brands_status ON brands(status);
CREATE INDEX IF NOT EXISTS idx_brands_code ON brands(code);
CREATE INDEX IF NOT EXISTS idx_processes_code ON processes(code);
CREATE INDEX IF NOT EXISTS idx_bp_brand_process ON brand_processes(brand_id, process_id);
CREATE INDEX IF NOT EXISTS idx_bp_status ON brand_processes(status);
CREATE INDEX IF NOT EXISTS idx_op_sched_bp ON operating_schedules(brand_process_id);
CREATE INDEX IF NOT EXISTS idx_cal_holidays_date ON calendar_holidays(holiday_date);
CREATE INDEX IF NOT EXISTS idx_cal_holidays_bp ON calendar_holidays(brand_process_id);
CREATE INDEX IF NOT EXISTS idx_pod_members_user ON pod_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_pod_members_pod ON pod_memberships(pod_id);
CREATE INDEX IF NOT EXISTS idx_emp_assignments_user ON employee_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_emp_assignments_brand ON employee_assignments(brand_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_user ON leave_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON leave_requests(status);
CREATE INDEX IF NOT EXISTS idx_leave_requests_dates ON leave_requests(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_leave_balances_user_yr ON employee_leave_balances(user_id, year);
CREATE INDEX IF NOT EXISTS idx_weekly_offs_user ON employee_weekly_offs(user_id);
CREATE INDEX IF NOT EXISTS idx_roster_schedules_month ON roster_schedules(month);
CREATE INDEX IF NOT EXISTS idx_roster_schedules_user ON roster_schedules(user_id);
CREATE INDEX IF NOT EXISTS idx_roster_schedules_pod ON roster_schedules(pod_id);
CREATE INDEX IF NOT EXISTS idx_rosters_period ON rosters(year, month);
CREATE INDEX IF NOT EXISTS idx_roster_assign_version ON roster_assignments(roster_version_id, date);
CREATE INDEX IF NOT EXISTS idx_roster_assign_user ON roster_assignments(user_id, date);
CREATE INDEX IF NOT EXISTS idx_conflicts_version_status ON roster_conflicts(roster_version_id, status);
CREATE INDEX IF NOT EXISTS idx_roster_coverage_version ON roster_coverage_gaps(roster_version_id);
CREATE INDEX IF NOT EXISTS idx_roster_conflicts_version ON roster_conflicts(roster_version_id);
