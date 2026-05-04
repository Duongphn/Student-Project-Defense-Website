import { Router } from 'express';
import * as qaController from '../controllers/qa.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { generateQuestionsSchema, submitAnswerSchema } from '../validators/qa.validator';

const router = Router();

router.use(authMiddleware);

router.post('/generate', validate(generateQuestionsSchema), qaController.generateQuestions);
router.post('/sessions/:id/submit', validate(submitAnswerSchema), qaController.submitAnswer);
router.get('/sessions', qaController.getSessions);
router.get('/sessions/:id', qaController.getSession);

export default router;
