-- RosterPro Relational Database Schema for MySQL 8+
-- Strict Foreign Key Enforcement, InnoDB Storage Engine, and UTF8MB4 Collation

SET FOREIGN_KEY_CHECKS = 0;

-- 1. Roles Table
CREATE TABLE IF NOT EXISTS roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL,
  description VARCHAR(255)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Users Table (Core Identity & Employee Profile)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(50) UNIQUE,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(191) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role_id INT NOT NULL,
  phone VARCHAR(50),
  avatar_url VARCHAR(255),
  designation VARCHAR(100) DEFAULT 'Customer Experience Specialist',
  department VARCHAR(100) DEFAULT 'Operations',
  employment_type VARCHAR(50) DEFAULT 'FULL_TIME', -- 'FULL_TIME', 'PART_TIME', 'CONTRACT'
  status VARCHAR(50) DEFAULT 'ACTIVE',             -- 'ACTIVE', 'INACTIVE', 'ON_LEAVE'
  joining_date DATE DEFAULT (CURRENT_DATE),
  work_location VARCHAR(150) DEFAULT 'Headquarters / Hybrid',
  admin_notes TEXT,
  is_active TINYINT(1) DEFAULT 1,
  activation_token VARCHAR(255),
  activation_expires_at DATETIME,
  password_reset_token VARCHAR(255),
  password_reset_expires_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Pods Table
CREATE TABLE IF NOT EXISTS pods (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) UNIQUE NOT NULL,
  code VARCHAR(50) UNIQUE NOT NULL,
  description TEXT,
  lead_id INT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pods_lead FOREIGN KEY (lead_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Pod Memberships Table (Relates Employees to Pods)
CREATE TABLE IF NOT EXISTS pod_memberships (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pod_id INT NOT NULL,
  user_id INT NOT NULL,
  is_lead TINYINT(1) DEFAULT 0,
  joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_pod_user (pod_id, user_id),
  CONSTRAINT fk_pm_pod FOREIGN KEY (pod_id) REFERENCES pods(id) ON DELETE CASCADE,
  CONSTRAINT fk_pm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Brands Table
CREATE TABLE IF NOT EXISTS brands (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) UNIQUE NOT NULL,
  code VARCHAR(50) UNIQUE NOT NULL,
  operating_calendar VARCHAR(50) NOT NULL DEFAULT '365_DAYS', -- '365_DAYS', 'EXCEPT_SUNDAYS', 'EXCEPT_HOLIDAYS', 'MON_TO_FRI'
  allocation_type VARCHAR(50) NOT NULL DEFAULT 'DEDICATED',   -- 'DEDICATED', 'SHARED'
  sla_target DECIMAL(5,2) DEFAULT 100.00,
  description TEXT,
  contact_email VARCHAR(191),
  contact_phone VARCHAR(50),
  status VARCHAR(50) DEFAULT 'ACTIVE', -- 'ACTIVE', 'INACTIVE'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Processes Table (CS, ACC, Retention, NDR, etc.)
CREATE TABLE IF NOT EXISTS processes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) UNIQUE NOT NULL,
  code VARCHAR(50) UNIQUE NOT NULL, -- 'CS', 'ACC', 'RETENTION', 'NDR'
  priority VARCHAR(50) DEFAULT 'MEDIUM',
  description TEXT,
  status VARCHAR(50) DEFAULT 'ACTIVE', -- 'ACTIVE', 'INACTIVE'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Brand-Process Bridge & Specific Configuration
CREATE TABLE IF NOT EXISTS brand_processes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  brand_id INT NOT NULL,
  process_id INT NOT NULL,
  operating_hours VARCHAR(100) DEFAULT '09:00 - 18:00',
  status VARCHAR(50) DEFAULT 'ACTIVE', -- 'ACTIVE', 'INACTIVE'
  min_staffing INT DEFAULT 1,
  target_staffing INT DEFAULT 2,
  max_staffing INT,
  continuous_coverage TINYINT(1) DEFAULT 0,
  calendar_type VARCHAR(50) DEFAULT 'CUSTOM',   -- '365_DAYS', 'MON_TO_SAT', 'MON_TO_FRI', 'CUSTOM'
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_brand_process (brand_id, process_id),
  CONSTRAINT fk_bp_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
  CONSTRAINT fk_bp_process FOREIGN KEY (process_id) REFERENCES processes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Granular Operating Schedules (Weekly Days 0=Sun .. 6=Sat per Brand-Process)
CREATE TABLE IF NOT EXISTS operating_schedules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  brand_process_id INT NOT NULL,
  day_of_week INT NOT NULL, -- 0 = Sunday, 1 = Monday, 2 = Tuesday, 3 = Wednesday, 4 = Thursday, 5 = Friday, 6 = Saturday
  day_name VARCHAR(20) NOT NULL,
  is_open TINYINT(1) NOT NULL DEFAULT 1,
  open_time VARCHAR(10) DEFAULT '09:00',
  close_time VARCHAR(10) DEFAULT '18:00',
  required_staffing INT DEFAULT 1,
  UNIQUE KEY uk_bp_day (brand_process_id, day_of_week),
  CONSTRAINT fk_os_bp FOREIGN KEY (brand_process_id) REFERENCES brand_processes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Calendar Public Holidays
CREATE TABLE IF NOT EXISTS calendar_holidays (
  id INT AUTO_INCREMENT PRIMARY KEY,
  brand_process_id INT,
  brand_id INT,
  name VARCHAR(150) NOT NULL,
  holiday_date DATE NOT NULL,
  is_closed TINYINT(1) DEFAULT 1,
  open_time VARCHAR(10),
  close_time VARCHAR(10),
  required_staffing INT DEFAULT 0,
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ch_bp FOREIGN KEY (brand_process_id) REFERENCES brand_processes(id) ON DELETE CASCADE,
  CONSTRAINT fk_ch_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Employee Brand & Process Assignments
CREATE TABLE IF NOT EXISTS employee_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  brand_id INT NOT NULL,
  process_id INT NOT NULL,
  assignment_type VARCHAR(50) DEFAULT 'DEDICATED', -- 'DEDICATED' or 'SHARED'
  is_primary TINYINT(1) DEFAULT 1,
  start_date DATE,
  end_date DATE,
  status VARCHAR(50) DEFAULT 'ACTIVE',             -- 'ACTIVE', 'INACTIVE'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ea_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ea_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
  CONSTRAINT fk_ea_process FOREIGN KEY (process_id) REFERENCES processes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Leave Policies Table
CREATE TABLE IF NOT EXISTS leave_policies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  leave_type VARCHAR(50) UNIQUE NOT NULL, -- 'CASUAL', 'SICK', 'EARNED', 'UNPAID', 'MATERNITY', 'PATERNITY', 'BEREAVEMENT'
  name VARCHAR(100) NOT NULL,
  annual_allowance DECIMAL(4,1) NOT NULL DEFAULT 12.0,
  is_paid TINYINT(1) DEFAULT 1,
  carry_forward_max DECIMAL(4,1) DEFAULT 0.0,
  requires_approval TINYINT(1) DEFAULT 1,
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Employee Leave Balances Table
CREATE TABLE IF NOT EXISTS employee_leave_balances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  leave_type VARCHAR(50) NOT NULL,
  year INT NOT NULL,
  allocated_days DECIMAL(4,1) NOT NULL DEFAULT 12.0,
  used_days DECIMAL(4,1) NOT NULL DEFAULT 0.0,
  pending_days DECIMAL(4,1) NOT NULL DEFAULT 0.0,
  remaining_days DECIMAL(4,1) NOT NULL DEFAULT 12.0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_user_leave_year (user_id, leave_type, year),
  CONSTRAINT fk_elb_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Employee Weekly Off Configurations
CREATE TABLE IF NOT EXISTS employee_weekly_offs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  off_type VARCHAR(50) NOT NULL DEFAULT 'FIXED', -- 'FIXED', 'MULTIPLE_FIXED', 'ROTATIONAL', 'CUSTOM'
  day_of_week INT,
  day_name VARCHAR(20),
  pattern VARCHAR(50),
  effective_from DATE NOT NULL,
  effective_to DATE,
  is_active TINYINT(1) DEFAULT 1,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ewo_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Leave Requests Table
CREATE TABLE IF NOT EXISTS leave_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  leave_type VARCHAR(50) NOT NULL,              -- 'CASUAL', 'SICK', 'EARNED', 'UNPAID', 'COMP_OFF'
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  duration_days DECIMAL(4,1) NOT NULL DEFAULT 1.0,
  is_half_day TINYINT(1) DEFAULT 0,
  half_day_period VARCHAR(20),
  reason TEXT NOT NULL,
  status VARCHAR(50) DEFAULT 'PENDING',         -- 'PENDING', 'RECOMMENDED', 'APPROVED', 'REJECTED', 'CANCELLED'
  pod_lead_recommendation VARCHAR(50),
  approver_id INT,
  approval_comments TEXT,
  reviewed_by INT,
  review_notes TEXT,
  reviewed_at DATETIME,
  cancelled_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_lr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_lr_approver FOREIGN KEY (approver_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_lr_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. Monthly Roster Schedules Table
CREATE TABLE IF NOT EXISTS roster_schedules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  month VARCHAR(10) NOT NULL,
  user_id INT NOT NULL,
  pod_id INT NOT NULL,
  brand_id INT NOT NULL,
  process_id INT NOT NULL,
  date DATE NOT NULL,
  shift_type VARCHAR(50) NOT NULL,
  status VARCHAR(50) DEFAULT 'PUBLISHED',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_rs_pod FOREIGN KEY (pod_id) REFERENCES pods(id),
  CONSTRAINT fk_rs_brand FOREIGN KEY (brand_id) REFERENCES brands(id),
  CONSTRAINT fk_rs_process FOREIGN KEY (process_id) REFERENCES processes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. Rosters Table
CREATE TABLE IF NOT EXISTS rosters (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(100) UNIQUE NOT NULL,
  month VARCHAR(10) NOT NULL,          -- e.g. '2026-11'
  year INT NOT NULL,
  scope VARCHAR(50) NOT NULL DEFAULT 'ORGANIZATION',
  scope_id INT,
  status VARCHAR(50) NOT NULL DEFAULT 'DRAFT',
  current_version INT NOT NULL DEFAULT 1,
  generated_by INT NOT NULL,
  published_by INT,
  published_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_roster_gen_user FOREIGN KEY (generated_by) REFERENCES users(id),
  CONSTRAINT fk_roster_pub_user FOREIGN KEY (published_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 24. Roster Versions Table
CREATE TABLE IF NOT EXISTS roster_versions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  roster_id INT NOT NULL,
  version_number INT NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'DRAFT',
  summary_json LONGTEXT,
  change_summary TEXT,
  created_by INT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_roster_version (roster_id, version_number),
  CONSTRAINT fk_rv_roster FOREIGN KEY (roster_id) REFERENCES rosters(id) ON DELETE CASCADE,
  CONSTRAINT fk_rv_user FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 25. Roster Assignments Table
CREATE TABLE IF NOT EXISTS roster_assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  roster_id INT NOT NULL,
  roster_version_id INT NOT NULL,
  user_id INT NOT NULL,
  brand_id INT NOT NULL,
  process_id INT NOT NULL,
  pod_id INT,
  date DATE NOT NULL,
  shift_type VARCHAR(50) DEFAULT 'GENERAL',
  start_time VARCHAR(10) DEFAULT '09:00',
  end_time VARCHAR(10) DEFAULT '18:00',
  source VARCHAR(50) DEFAULT 'AUTO',
  status VARCHAR(50) DEFAULT 'ASSIGNED',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_ver_user_date (roster_version_id, user_id, date),
  CONSTRAINT fk_ra_roster FOREIGN KEY (roster_id) REFERENCES rosters(id) ON DELETE CASCADE,
  CONSTRAINT fk_ra_version FOREIGN KEY (roster_version_id) REFERENCES roster_versions(id) ON DELETE CASCADE,
  CONSTRAINT fk_ra_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ra_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
  CONSTRAINT fk_ra_process FOREIGN KEY (process_id) REFERENCES processes(id) ON DELETE CASCADE,
  CONSTRAINT fk_ra_pod FOREIGN KEY (pod_id) REFERENCES pods(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 20. Roster Coverage Gaps Table
CREATE TABLE IF NOT EXISTS roster_coverage_gaps (
  id INT AUTO_INCREMENT PRIMARY KEY,
  roster_id INT NOT NULL,
  roster_version_id INT NOT NULL,
  date DATE NOT NULL,
  brand_id INT NOT NULL,
  process_id INT NOT NULL,
  required_staffing INT NOT NULL,
  assigned_staffing INT NOT NULL,
  shortage INT NOT NULL,
  reason TEXT,
  recommendation TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rcg_roster FOREIGN KEY (roster_id) REFERENCES rosters(id) ON DELETE CASCADE,
  CONSTRAINT fk_rcg_version FOREIGN KEY (roster_version_id) REFERENCES roster_versions(id) ON DELETE CASCADE,
  CONSTRAINT fk_rcg_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
  CONSTRAINT fk_rcg_process FOREIGN KEY (process_id) REFERENCES processes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 28. Roster Conflicts Table
CREATE TABLE IF NOT EXISTS roster_conflicts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  roster_id INT NOT NULL,
  roster_version_id INT NOT NULL,
  date DATE NOT NULL,
  user_id INT,
  brand_id INT,
  process_id INT,
  conflict_type VARCHAR(100) NOT NULL,
  severity VARCHAR(50) NOT NULL,
  description TEXT NOT NULL,
  suggested_resolution TEXT,
  status VARCHAR(50) DEFAULT 'OPEN',
  resolved_at DATETIME,
  resolved_by INT,
  resolution_notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_conf_roster FOREIGN KEY (roster_id) REFERENCES rosters(id) ON DELETE CASCADE,
  CONSTRAINT fk_conf_version FOREIGN KEY (roster_version_id) REFERENCES roster_versions(id) ON DELETE CASCADE,
  CONSTRAINT fk_conf_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_conf_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE SET NULL,
  CONSTRAINT fk_conf_process FOREIGN KEY (process_id) REFERENCES processes(id) ON DELETE SET NULL,
  CONSTRAINT fk_conf_res_by FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Performance & Relational Indexes
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_employee_id ON users(employee_id);
CREATE INDEX idx_users_role ON users(role_id);
CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_brands_status ON brands(status);
CREATE INDEX idx_brands_code ON brands(code);
CREATE INDEX idx_processes_code ON processes(code);
CREATE INDEX idx_bp_brand_process ON brand_processes(brand_id, process_id);
CREATE INDEX idx_bp_status ON brand_processes(status);
CREATE INDEX idx_op_sched_bp ON operating_schedules(brand_process_id);
CREATE INDEX idx_cal_holidays_date ON calendar_holidays(holiday_date);
CREATE INDEX idx_cal_holidays_bp ON calendar_holidays(brand_process_id);
CREATE INDEX idx_pod_members_user ON pod_memberships(user_id);
CREATE INDEX idx_pod_members_pod ON pod_memberships(pod_id);
CREATE INDEX idx_emp_assignments_user ON employee_assignments(user_id);
CREATE INDEX idx_emp_assignments_brand ON employee_assignments(brand_id);
CREATE INDEX idx_leave_requests_user ON leave_requests(user_id);
CREATE INDEX idx_leave_requests_status ON leave_requests(status);
CREATE INDEX idx_leave_requests_dates ON leave_requests(start_date, end_date);
CREATE INDEX idx_leave_balances_user_yr ON employee_leave_balances(user_id, year);
CREATE INDEX idx_weekly_offs_user ON employee_weekly_offs(user_id);
CREATE INDEX idx_roster_schedules_month ON roster_schedules(month);
CREATE INDEX idx_roster_schedules_user ON roster_schedules(user_id);
CREATE INDEX idx_roster_schedules_pod ON roster_schedules(pod_id);
CREATE INDEX idx_rosters_period ON rosters(year, month);
CREATE INDEX idx_roster_assign_version ON roster_assignments(roster_version_id, date);
CREATE INDEX idx_roster_assign_user ON roster_assignments(user_id, date);
CREATE INDEX idx_conflicts_version_status ON roster_conflicts(roster_version_id, status);
CREATE INDEX idx_roster_coverage_version ON roster_coverage_gaps(roster_version_id);
CREATE INDEX idx_roster_conflicts_version ON roster_conflicts(roster_version_id);

SET FOREIGN_KEY_CHECKS = 1;
