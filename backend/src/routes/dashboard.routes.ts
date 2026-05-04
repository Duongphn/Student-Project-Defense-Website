import { Router } from 'express';
import * as dashboardController from '../controllers/dashboard.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/stats', dashboardController.getStats);
router.get('/score-history', dashboardController.getScoreHistory);
router.get('/skills', dashboardController.getSkills);
router.get('/activities', dashboardController.getActivities);

export default router;
