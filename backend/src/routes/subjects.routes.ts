import { Router } from 'express';
import * as subjectsController from '../controllers/subjects.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);
router.get('/', subjectsController.listSubjects);

export default router;
