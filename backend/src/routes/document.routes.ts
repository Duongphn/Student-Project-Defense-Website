import { Router } from 'express';
import * as docController from '../controllers/document.controller';
import * as analysisController from '../controllers/analysis.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { upload, verifyUploadedFileType } from '../middleware/upload.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';

const router = Router();

router.use(authMiddleware);

router.post('/upload', upload.single('file'), verifyUploadedFileType, docController.uploadDocument);
router.get('/', docController.getDocuments);
router.get('/:id', docController.getDocument);
router.get('/:id/file', docController.downloadDocument);
router.delete('/:id', docController.deleteDocument);

// Analysis trigger
router.post('/:id/analyze', rateLimit({ windowMs: 60 * 1000, max: 6 }), analysisController.analyzeDocument);
router.get('/:id/analysis', analysisController.getDocumentAnalysis);

export default router;
