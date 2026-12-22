# RosterPro — Smart Workforce & Roster Management System

> **Enterprise workforce scheduling and operational calendar governance engine built for multi-brand D2C customer operations.**  
> Developed by **Anushka Patil** for the Datastraw Tech Internship Assessment.

---

## ⚡ Quick Start

### 1. Prerequisites
- **Node.js**: v20+ or v22+
- **npm** or **pnpm**

### 2. Backend Setup
```bash
cd backend
npm install
node src/database/seed.js   # Initializes and seeds relational database
node src/server.js          # Starts API server on http://localhost:5000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev                 # Starts Vite dev server on http://localhost:5173
```

---

## 🔑 Demo Personas & Credentials

| Role | Name | Email | Password | Access Scope |
|---|---|---|---|---|
| **Super Admin** | Sarah Jenkins | `admin@rosterpro.com` | `Admin123!` | Full organizational governance & roster publishing |
| **Pod Lead** | Priya Sharma | `priya.lead@rosterpro.com` | `PodLead123!` | Pod Beta supervision (team schedules & leaves) |
| **Frontline Specialist** | Rohan Mehta | `rohan.mehta@rosterpro.com` | `Employee123!` | Personal shift schedule, leave & comp-off claims |

*(Note: You can also use the **1-Click Demo Persona Switcher** in the app header to switch roles instantly without typing credentials.)*

---

## 🏗️ Core Architecture & Principles

1. **Heterogeneous Brand Calendars**:
   - Models independent operating hours per brand (e.g. AuraStyle 24/7/365 continuous vs GlowSkin closed on Sundays).
   - Staff are never scheduled on closed days or uncontracted hours.

2. **80/20 Pod Structure**:
   - 80% of specialists are dedicated to their primary brand for deep process expertise.
   - 20% form a shared cross-trained floater pool (Customer Support, Abandoned Cart, Retention, NDR) to absorb leave surges.

3. **Deterministic Heuristic Solver (< 1.5s)**:
   - Solves full-month schedules in under 1.5 seconds.
   - Enforces statutory 12-hour rest periods and maximum consecutive working day limits.
   - Zero double-bookings backed by relational database constraint: `UNIQUE(roster_version_id, user_id, date)`.

4. **Truth in Scheduling (Zero Phantom Data)**:
   - When required staffing exceeds available eligible headcount, the system explicitly logs an auditable deficit in `roster_coverage_gaps` rather than creating phantom assignments.

5. **3-Tier Role-Based Access Control (RBAC)**:
   - Strict separation of responsibilities between Super Admins, Pod Leads, and Frontline Specialists with anti-escalation and self-approval guards.

---

## 🧪 Automated Verification & Database Inspection

To verify the system or inspect live relational tables:

```bash
cd backend

# Inspect database tables, users, pods, and assignments in real-time
npm run db:inspect

# Re-seed the clean assessment scenario baseline
npm run db:scenario

# Run end-to-end automated rubric verification (start server with 'npm start' first)
npm run test:e2e
```

---

## 💻 Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS v4, Lucide Icons, GSAP (Masked continuous fluid motion)
- **Backend**: Node.js, Express.js, JWT Authentication, Bcrypt
- **Database**: SQLite3 (`node:sqlite`) with strict foreign keys (`PRAGMA foreign_keys = ON;`)
- **Theme**: Luxury obsidian dark mode (`#1A1A1D`, `#202024`) with crimson accents (`#950740`, `#C3073F`)
