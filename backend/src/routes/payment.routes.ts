import { Router } from 'express';
import * as paymentController from '../controllers/payment.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import { checkoutSchema } from '../validators/payment.validator';

const router = Router();

const checkoutLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10 });
const syncLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });

router.post('/checkout', authMiddleware, checkoutLimiter, validate(checkoutSchema), paymentController.checkout);
router.get('/orders', authMiddleware, paymentController.listOrders);
router.get('/orders/:orderCode', authMiddleware, paymentController.getOrder);
router.post('/orders/:orderCode/sync', authMiddleware, syncLimiter, paymentController.syncOrder);
// Webhook: public, không auth — bảo vệ bằng verify chữ ký checksum.
router.post('/webhook', paymentController.webhook);

export default router;
