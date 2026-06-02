import { Router } from 'express';
import * as sessionController from '../controllers/session.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.post('/', sessionController.createSession);
router.get('/', sessionController.getSessions);
router.get('/:id', sessionController.getSessionDetail);
router.delete('/:id', sessionController.deleteSession);

export default router;
