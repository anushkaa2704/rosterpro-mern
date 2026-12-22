import { Router } from 'express';
import { employeeManagementController } from '../controllers/employeeManagementController.js';
import { adminController } from '../controllers/adminController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = Router();

// All employee routes require active authentication
router.use(authenticateUser);

// 1. Directory Listing (Admin sees all, Pod Lead sees assigned pod only, Employee blocked)
router.get(
  '/',
  authorizeRole(['ADMIN', 'POD_LEAD']),
  employeeManagementController.getEmployees
);

// 2. Individual Employee Profile (Admin: all, Pod Lead: pod members, Employee: self only)
router.get(
  '/:id',
  authorizeRole(['ADMIN', 'POD_LEAD', 'EMPLOYEE']),
  employeeManagementController.getEmployeeById
);

// 3. Create Employee (Admin only - automatically assigns EMPLOYEE role)
router.post(
  '/',
  authorizeRole(['ADMIN']),
  employeeManagementController.createEmployee
);

// 4. Update Employee (Admin full access, Pod Lead within assigned pod)
router.put(
  '/:id',
  authorizeRole(['ADMIN', 'POD_LEAD']),
  employeeManagementController.updateEmployee
);

// 5. Toggle / Update Status (Active, Inactive, On Leave)
router.patch(
  '/:id/status',
  authorizeRole(['ADMIN']),
  employeeManagementController.updateEmployeeStatus
);

router.delete(
  '/:id',
  authorizeRole(['ADMIN']),
  adminController.deleteEmployee
);

// 6. Sub-resource: Brand & Process Assignments
router.get(
  '/:id/assignments',
  authorizeRole(['ADMIN', 'POD_LEAD', 'EMPLOYEE']),
  employeeManagementController.getAssignments
);

router.post(
  '/:id/assignments',
  authorizeRole(['ADMIN']),
  employeeManagementController.addAssignment
);

router.put(
  '/:id/assignments/:assignmentId',
  authorizeRole(['ADMIN']),
  employeeManagementController.updateAssignment
);

router.delete(
  '/:id/assignments/:assignmentId',
  authorizeRole(['ADMIN']),
  employeeManagementController.deleteAssignment
);

export default router;

