import express from 'express';
import { brandController } from '../controllers/brandController.js';
import { adminController } from '../controllers/adminController.js';
import { processController } from '../controllers/processController.js';
import { authenticateUser } from '../middleware/auth.js';
import { authorizeRole } from '../middleware/rbac.js';

const router = express.Router();

// Public brand list with RBAC visibility (Admin, Pod Lead, Employee)
router.get('/', authenticateUser, brandController.getBrands);
router.get('/:id', authenticateUser, brandController.getBrandById);

// Admin-only Brand Operations
router.post('/', authenticateUser, authorizeRole(['ADMIN']), brandController.createBrand);
router.put('/:id', authenticateUser, authorizeRole(['ADMIN']), brandController.updateBrand);
router.patch('/:id/status', authenticateUser, authorizeRole(['ADMIN']), brandController.updateBrandStatus);
router.delete('/:id', authenticateUser, authorizeRole(['ADMIN']), adminController.deleteBrand);

// Brand-specific processes
router.get('/:brandId/processes', authenticateUser, processController.getBrandProcesses);
router.post('/:brandId/processes', authenticateUser, authorizeRole(['ADMIN']), processController.addProcessToBrand);

export default router;

