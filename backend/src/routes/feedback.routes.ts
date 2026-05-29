import { Router } from 'express';
import * as feedbackController from '../controllers/feedback.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { createFeedbackSchema } from '../validators/feedback.validator';

const router = Router();

const feedbackLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5 });

router.post('/', authMiddleware, feedbackLimiter, validate(createFeedbackSchema), feedbackController.createFeedback);

export default router;
