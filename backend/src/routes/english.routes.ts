import { Router } from 'express';
import * as englishController from '../controllers/english.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/specializations', englishController.getSpecializations);
router.get('/vocabulary', englishController.getVocabulary);
router.post('/vocabulary', englishController.createVocabulary);
router.put('/vocabulary/:id', englishController.updateVocabulary);
router.delete('/vocabulary/:id', englishController.deleteVocabulary);
router.get('/phrases', englishController.getPhrases);
router.get('/progress', englishController.getProgress);
router.post('/progress', englishController.updateProgress);
router.get('/documents/:documentId', englishController.getDocumentEnglishSet);
router.post('/documents/:documentId/generate', englishController.generateDocumentEnglishSet);

export default router;
