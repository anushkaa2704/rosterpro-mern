import express from 'express';
import { rosterController } from '../controllers/rosterController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

// Pre-generation check & Generation (Admin only)
router.post('/pre-validate', authenticateUser, authorizeRole(['ADMIN']), rosterController.preValidate);
router.post('/generate', authenticateUser, authorizeRole(['ADMIN']), rosterController.generateRoster);

// Roster Listing and Details (Admin, Pod Lead, Employee scoped)
router.get('/', authenticateUser, rosterController.getRosters);
router.get('/:id', authenticateUser, rosterController.getRosterById);
router.get('/:id/assignments', authenticateUser, rosterController.authorizeRosterScope, rosterController.getRosterAssignments);
router.get('/:id/coverage', authenticateUser, rosterController.authorizePodCoverageScope, rosterController.getRosterCoverage);
router.get('/:id/conflicts', authenticateUser, rosterController.authorizeRosterScope, rosterController.getRosterConflicts);

// Roster Validation, Publishing & Regeneration (Admin only)
router.post('/:id/validate', authenticateUser, authorizeRole(['ADMIN']), rosterController.validateRoster);
router.post('/:id/publish', authenticateUser, authorizeRole(['ADMIN']), rosterController.publishRoster);
router.post('/:id/regenerate', authenticateUser, authorizeRole(['ADMIN']), rosterController.regenerateRoster);

// Conflict Center Resolution & Dismissal (Admin only)
router.patch('/:id/conflicts/:conflictId/resolve', authenticateUser, authorizeRole(['ADMIN']), rosterController.resolveConflict);
router.patch('/:id/conflicts/:conflictId/dismiss', authenticateUser, authorizeRole(['ADMIN']), rosterController.dismissConflict);

// Export Functionality (Admin, Pod Lead, Employee scoped)
router.get('/:id/export/assignments', authenticateUser, rosterController.authorizeRosterScope, rosterController.exportAssignments);
router.get('/:id/export/coverage', authenticateUser, rosterController.authorizePodCoverageScope, rosterController.exportCoverageReport);

// Versioning History & Comparison
router.get('/:id/versions', authenticateUser, rosterController.authorizeRosterScope, rosterController.getVersions);
router.get('/:id/compare', authenticateUser, rosterController.authorizeRosterScope, rosterController.compareVersions);

// Manual Assignment Modifications (Admin only)
router.post('/:id/assignments', authenticateUser, authorizeRole(['ADMIN']), (req, res) => {
  req.body.action = 'ADD';
  rosterController.modifyAssignment(req, res);
});
router.patch('/:id/assignments/:assignmentId', authenticateUser, authorizeRole(['ADMIN']), (req, res) => {
  req.body.action = 'REPLACE';
  rosterController.modifyAssignment(req, res);
});
router.delete('/:id/assignments/:assignmentId', authenticateUser, authorizeRole(['ADMIN']), (req, res) => {
  req.body.action = 'REMOVE';
  rosterController.modifyAssignment(req, res);
});

export default router;

