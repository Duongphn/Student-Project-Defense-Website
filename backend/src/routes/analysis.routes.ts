import { Router } from 'express';
import * as analysisController from '../controllers/analysis.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/latest', analysisController.getLatestAnalysis);
router.get('/overall', analysisController.getOverallAnalysis);
router.get('/:id', analysisController.getAnalysis);

export default router;
