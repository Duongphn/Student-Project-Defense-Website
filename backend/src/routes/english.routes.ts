import { Router } from 'express';
import * as englishController from '../controllers/english.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  createVocabularySchema,
  updateVocabularySchema,
  updateProgressSchema,
} from '../validators/english.validator';

const router = Router();

router.use(authMiddleware);

router.get('/specializations', englishController.getSpecializations);
router.get('/vocabulary', englishController.getVocabulary);
router.post('/vocabulary', validate(createVocabularySchema), englishController.createVocabulary);
router.put('/vocabulary/:id', validate(updateVocabularySchema), englishController.updateVocabulary);
router.delete('/vocabulary/:id', englishController.deleteVocabulary);
router.get('/phrases', englishController.getPhrases);
router.get('/progress', englishController.getProgress);
router.post('/progress', validate(updateProgressSchema), englishController.updateProgress);
router.get('/documents/:documentId', englishController.getDocumentEnglishSet);
router.post('/documents/:documentId/generate', englishController.generateDocumentEnglishSet);

export default router;
