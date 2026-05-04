import { Router } from 'express';
import * as docController from '../controllers/document.controller';
import * as analysisController from '../controllers/analysis.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { upload } from '../middleware/upload.middleware';

const router = Router();

router.use(authMiddleware);

router.post('/upload', upload.single('file'), docController.uploadDocument);
router.get('/', docController.getDocuments);
router.get('/:id', docController.getDocument);
router.delete('/:id', docController.deleteDocument);

// Analysis trigger
router.post('/:id/analyze', analysisController.analyzeDocument);
router.get('/:id/analysis', analysisController.getAnalysis);

export default router;
