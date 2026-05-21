import { Router } from 'express';
import { requireAdmin } from '../middleware/requireAdmin.middleware';
import * as adminController from '../controllers/admin.controller';

const router = Router();

router.use(requireAdmin);

router.get('/stats', adminController.getStats);
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUserById);
router.patch('/users/:id/lock', adminController.lockUser);
router.get('/documents', adminController.getDocumentStats);
router.get('/system', adminController.getSystemHealth);

export default router;
