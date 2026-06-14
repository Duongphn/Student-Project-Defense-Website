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
export default router;

// Callback VietQR.vn: public — bảo vệ bằng Basic auth (token) + Bearer JWT (sync).
// Router riêng, mount tại /vqr trong app.ts vì dashboard VietQR khai báo theo format
// {URL kết nối}/{URL Path}/api/token_generate và .../bank/api/transaction-sync
// với URL Path mặc định là "vqr".
const callbackLimiter = rateLimit({ windowMs: 60 * 1000, max: 60 });
export const vietqrCallbackRouter = Router();
vietqrCallbackRouter.post('/api/token_generate', callbackLimiter, paymentController.vietqrToken);
vietqrCallbackRouter.post('/bank/api/transaction-sync', callbackLimiter, paymentController.vietqrTransactionSync);
