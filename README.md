# RosterPro - Smart Workforce & Roster Management System

RosterPro helps multi-brand customer operations teams plan staff schedules, manage leave, and keep operational calendars aligned. It replaces spreadsheet-based coordination with a role-scoped roster, leave, and workforce management workflow.

## Features and User Workflows

- **Admin:** manage employees, pods, brands, processes, policies, and calendars; generate, validate, publish, and regenerate rosters; review leave; inspect coverage, conflicts, analytics, and audit logs.
- **Pod Lead:** view pod members and rosters, review leave recommendations, and submit roster change requests for their pod.
- **Employee:** view their profile and roster, manage availability, submit or cancel leave requests, and view leave balances.
- Role-based access control scopes employee and pod-lead access; admins have organization-wide management access.
- Roster assignments are protected by a MongoDB compound unique index on roster version, user, and date. Roster generation and validation use MongoDB transactions.

## Technologies

- MongoDB Atlas and Mongoose
- Node.js (v22.5 or later) and Express.js
- React 19, Vite, Tailwind CSS v4, and Axios
- JWT authentication and bcrypt password hashing

## Application Architecture

```text
backend/src/
  config/       MongoDB connection and runtime configuration
  controllers/  HTTP request handlers
  database/     MongoDB seed script
  middleware/   Authentication, authorization, and audit helpers
  models/       Mongoose schemas and model exports
  routes/       Express API routes
  services/     Roster generation, validation, coverage, and conflict logic
  server.js     Express app, MongoDB connection, and route mounting
frontend/src/
  components/   Shared and feature-specific UI
  pages/        Application pages
  services/     API clients and browser-side service helpers
```

The browser calls the API through the Axios client in `frontend/src/services/api.js`. Express mounts the route modules in `backend/src/server.js`; authentication and role checks guard routes before controllers and roster services access Mongoose models. Models persist application data in MongoDB Atlas, and controllers return JSON responses to the client.

## Setup and Installation

### Prerequisites

- Node.js v22.5 or later and npm
- MongoDB Atlas cluster and database user, with network access enabled for your development machine

### Configure environment

From the repository root, copy both example files:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

In `backend/.env`, replace the placeholders:

```dotenv
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>/<database>?retryWrites=true&w=majority
JWT_SECRET=<a-long-random-private-secret>
```

Keep both `.env` files private and out of Git. The frontend's `VITE_API_BASE_URL` defaults to `http://localhost:5000/api`; change it in `frontend/.env` only if your backend uses a different URL.

## Run the Application

Install dependencies, then seed the configured MongoDB database:

```powershell
npm --prefix backend install
npm --prefix frontend install
npm --prefix backend run seed
```

Start the backend and frontend in separate terminals:

```powershell
npm --prefix backend run dev
```

```powershell
npm --prefix frontend run dev
```

The backend listens on `http://localhost:5000`; its MongoDB status is reported at `http://localhost:5000/api/health`. Vite prints the frontend URL when its development server starts.

## Seeded Evaluation Accounts

Run the seed command against your configured development database before using these credentials.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@rosterpro.com` | `AdminPassword123!` |
| Pod Lead | `priya.lead@rosterpro.com` | `PodLead123!` |
| Employee | `rohan.mehta@rosterpro.com` | `Employee123!` |

These are evaluation credentials, not production credentials. Replace or disable seeded accounts before using a non-disposable environment.

## Screenshots and Demo

### Landing Page

![Landing Page Hero](docs/screenshots/landing-hero.jpg)

![Built for Every Stakeholder](docs/screenshots/landing-stakeholders.jpg)

### RBAC Login Portal

![RBAC Login Portal](docs/screenshots/login-portal.png)

### Super Admin Dashboard

![Super Admin Organization Overview](docs/screenshots/admin-overview.png)

![Super Admin Workforce and Pods](docs/screenshots/admin-workforce.png)

![Super Admin Brand Directory](docs/screenshots/admin-brands.png)

![Super Admin Operating Calendars](docs/screenshots/admin-calendars.png)

![Super Admin Master Roster](docs/screenshots/admin-roster.png)

![Super Admin Leave Governance](docs/screenshots/admin-leaves.png)

### Pod Lead Dashboard

![Pod Lead Pod Employees](docs/screenshots/pod-lead-dashboard.png)

![Pod Lead Leave Approvals](docs/screenshots/pod-lead-leaves.png)

### Employee Dashboard & Demo Link

**Pending:** Employee dashboard screenshots are not yet included because `/employee` currently hits a runtime error on its default `AvailabilityCalendar` tab (API response shape mismatch). A hosted demonstration link can also be added here before submission.

## AI Development Experience (Code0)

Code0 (`frigga.code0`) supported repository exploration, implementation, and verification. Its suggestions were checked against the source, routes, configuration, and available build/static checks.

| Activity | How Code0 helped | What was independently verified | Final outcome |
|---|---|---|---|
| Architecture discovery and end-to-end roster flow trace | Traced persistence, routes, and roster generation and surfaced that legacy SQLite/MySQL traces conflicted with the MongoDB requirement. | Backend configuration, Mongoose models, server connection, and generation flow were inspected; runtime imports and scripts were searched. | Confirmed MongoDB/Mongoose persistence and removed the obsolete SQL runtime artifacts. |
| Planned MERN migration design | Flagged the ESM-versus-CommonJS compatibility risk, versioned booking uniqueness, replica-set transaction requirement, and API response-casing parity. | ESM imports/exports, `{ rosterVersionId, userId, date }` uniqueness, `session.withTransaction()`, and frontend/backend response fields were checked in source. | Preserved the ESM/MERN structure, duplicate-booking protection, transaction approach, and compatible API response conventions. |
| Pure-MERN verification audit | Identified the leftover SQLite scripts, `/calendars` versus `/calendar` route mismatch, and tracked `.env` files. | Source and package manifests, frontend calendar calls, backend route mounts, and Git tracking were checked. | Removed the obsolete SQL artifacts, corrected the calendar path, and removed environment files from Git tracking. |
| Security and RBAC hardening | Located availability and roster scoping gaps, cross-pod leave-review gaps, an ungated demo-login path, and a hardcoded JWT fallback. | Availability and roster filters, cross-pod review responses, demo-login gate/audit behavior, and mandatory `JWT_SECRET` configuration were inspected. | Applied caller/pod scoping, cross-pod 403 checks, non-production demo-login gating/audit, and fail-fast secret validation. |
| Business logic validation and README alignment | Identified missing strict leave-date and overlap checks plus stale Node and demo-password documentation. | Impossible calendar dates, active-leave overlap behavior, Node engine requirement, and seeded credentials were checked against implementation/configuration. | Added strict date validation and a 409 overlap guard and aligned setup documentation with Node v22.5+ and the seeded accounts. |

## Known Limitations

- Roster generation currently operates within a single-month window and uses a deterministic heuristic; review generated schedules before publishing.
- One-click demo login is for evaluation only and is disabled in production; it can also be disabled elsewhere with `ENABLE_DEMO_LOGIN=false`.
- MongoDB transactions require a replica set; use an Atlas configuration that supports transactions.
- The frontend's full ESLint run currently reports 327 errors and 20 warnings, including existing unused-import and React hook diagnostics. The production build passes; lint cleanup remains separate work.
- Screenshots for the Employee dashboard and a hosted demo link remain to be added; see the Screenshots and Demo section above.
