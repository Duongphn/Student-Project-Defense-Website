import { Router } from 'express';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { trackVisit } from '../controllers/visit.controller';

const router = Router();

// Public beacon. IP rate-limit vừa đủ rộng cho tải thật nhưng chặn spam làm
// phồng số liệu (một client không thể tự bơm hàng nghìn lượt).
const visitLimiter = rateLimit({ windowMs: 60 * 1000, max: 30 });

router.post('/', visitLimiter, trackVisit);

export default router;
