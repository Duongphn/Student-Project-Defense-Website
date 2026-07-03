import { Router } from 'express';
import * as dashboardController from '../controllers/dashboard.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/stats', dashboardController.getStats);
router.get('/score-history', dashboardController.getScoreHistory);
router.get('/skills', dashboardController.getSkills);
router.get('/activities', dashboardController.getActivities);
router.get('/progress', dashboardController.getProgress);
router.get('/history', dashboardController.getHistory);
router.get('/insights', dashboardController.getInsights);

export default router;
