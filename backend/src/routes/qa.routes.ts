import { Router } from 'express';
import * as qaController from '../controllers/qa.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { generateQuestionsSchema, submitAnswerSchema } from '../validators/qa.validator';

const router = Router();

router.use(authMiddleware);

const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });

router.post('/generate', aiLimiter, validate(generateQuestionsSchema), qaController.generateQuestions);
router.post('/sessions/:id/submit', aiLimiter, validate(submitAnswerSchema), qaController.submitAnswer);
router.get('/sessions', qaController.getSessions);
router.get('/sessions/:id', qaController.getSession);
router.get('/document/:id/score', qaController.getDocumentQAScore);

export default router;
