import { Router } from 'express';
import * as englishController from '../controllers/english.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import {
  createVocabularySchema,
  updateVocabularySchema,
  updateProgressSchema,
} from '../validators/english.validator';
import { startSpeakingSchema } from '../validators/defense.validator';

const router = Router();

router.use(authMiddleware);

const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });

router.get('/specializations', englishController.getSpecializations);
router.get('/vocabulary', englishController.getVocabulary);
router.post('/vocabulary', validate(createVocabularySchema), englishController.createVocabulary);
router.put('/vocabulary/:id', validate(updateVocabularySchema), englishController.updateVocabulary);
router.delete('/vocabulary/:id', englishController.deleteVocabulary);
router.get('/phrases', englishController.getPhrases);
router.get('/progress', englishController.getProgress);
router.post('/progress', validate(updateProgressSchema), englishController.updateProgress);
router.get('/documents/:documentId', englishController.getDocumentEnglishSet);
// aiLimiter: route này có thể chạy vision OCR (tốn phí) TRƯỚC khi reserve credit; với
// PDF scan OCR rỗng thì mỗi lần gọi lại re-OCR mà không tính phí → giới hạn để chặn lạm dụng.
router.post('/documents/:documentId/generate', aiLimiter, englishController.generateDocumentEnglishSet);
// Luyện nói theo chủ đề — answer/next/report/tts dùng chung endpoints /qa/defense/:id/*.
router.post('/speaking/start', aiLimiter, validate(startSpeakingSchema), englishController.startSpeakingPractice);

export default router;
