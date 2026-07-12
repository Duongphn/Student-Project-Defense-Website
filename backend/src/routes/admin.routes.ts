import { Router } from 'express';
import { requireAdmin } from '../middleware/requireAdmin.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import * as adminController from '../controllers/admin.controller';

const router = Router();

// requireAdmin first: unauthenticated requests fail fast and don't consume
// rate-limit slots — keeps the counter meaningful for actual admins.
router.use(requireAdmin);

// 60 requests/minute is generous for a human admin; tight enough to block scrapers.
const adminLimiter = rateLimit({ windowMs: 60 * 1000, max: 60 });
router.use(adminLimiter);

router.get('/stats', adminController.getStats);
router.get('/visits', adminController.getVisits);
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUserById);
router.patch('/users/:id/lock', adminController.lockUser);
router.post('/users/:id/credits', adminController.grantCredits);
router.get('/users/:id/credits/history', adminController.getCreditHistory);
router.get('/documents', adminController.getDocumentStats);
router.get('/transactions', adminController.getTransactions);
router.get('/system', adminController.getSystemHealth);
router.get('/feedback', adminController.getFeedback);
router.patch('/feedback/:id', adminController.updateFeedbackStatus);

export default router;
