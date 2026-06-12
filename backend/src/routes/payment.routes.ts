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
// Callback VietQR.vn: public — bảo vệ bằng Basic auth (token) + Bearer JWT (sync).
const callbackLimiter = rateLimit({ windowMs: 60 * 1000, max: 60 });
router.post('/vietqr/token', callbackLimiter, paymentController.vietqrToken);
router.post('/vietqr/bank/api/transaction-sync', callbackLimiter, paymentController.vietqrTransactionSync);

export default router;
