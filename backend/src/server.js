import express from 'express';
import cors from 'cors';
import { config } from './config/index.js';
import { initSchema, query, getActiveEngine } from './database/db.js';
import { seedDatabase } from './database/seed.js';

import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import podLeadRoutes from './routes/podLeadRoutes.js';
import employeeRoutes from './routes/employeeRoutes.js';
import employeeManagementRoutes from './routes/employeeManagementRoutes.js';
import brandRoutes from './routes/brandRoutes.js';
import processRoutes from './routes/processRoutes.js';
import calendarRoutes from './routes/calendarRoutes.js';
import assignmentRoutes from './routes/assignmentRoutes.js';
import leaveRoutes from './routes/leaveRoutes.js';
import leavePolicyRoutes from './routes/leavePolicyRoutes.js';
import weeklyOffRoutes from './routes/weeklyOffRoutes.js';
import compoffRoutes from './routes/compoffRoutes.js';
import availabilityRoutes from './routes/availabilityRoutes.js';
import rosterRoutes from './routes/rosterRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Initialize Database on Startup
initSchema();
try {
  const usersCount = query.get('SELECT COUNT(*) as c FROM users').c;
  if (usersCount === 0) {
    console.log('[Server] Empty database detected. Running initial seed...');
    seedDatabase();
  }
} catch (err) {
  console.log('[Server] Database initialization check:', err.message);
  seedDatabase();
}

// Welcome Root Route
app.get('/', (req, res) => {
  res.json({
    status: 'ONLINE',
    message: 'Welcome to RosterPro RBAC & Operations Backend API!',
    healthCheck: '/api/health',
    version: '1.0.0'
  });
});

// Healthcheck Route
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ONLINE',
    system: 'RosterPro RBAC & Operations Backend',
    database: getActiveEngine() === 'mysql' ? 'MySQL 8 (Active Pool)' : 'SQLite (Active WAL)',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Mount Role-Specific & Authentication API Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/pod-lead', podLeadRoutes);
app.use('/api/employee', employeeRoutes);
app.use('/api/employees', employeeManagementRoutes);
app.use('/api/brands', brandRoutes);
app.use('/api/processes', processRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/leave-policies', leavePolicyRoutes);
app.use('/api/weekly-offs', weeklyOffRoutes);
app.use('/api/compoff', compoffRoutes);
app.use('/api/availability', availabilityRoutes);
app.use('/api/rosters', rosterRoutes);
app.use('/api/notifications', notificationRoutes);

// Global 404 Handler for Unknown APIs
app.use('/api/*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint '${req.method} ${req.originalUrl}' does not exist.`
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Unhandled Server Error]', err);
  res.status(500).json({
    success: false,
    message: 'An internal server error occurred.'
  });
});

// Start Server Listener
if (process.env.NODE_ENV !== 'test') {
  app.listen(config.port, () => {
    console.log(`[RosterPro Backend] Server listening on http://localhost:${config.port}`);
    console.log(`[RosterPro Backend] Role-Based Access Control (RBAC) Active`);
  });
}

export default app;

