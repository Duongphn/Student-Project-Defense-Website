import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import { validate } from '../middleware/validate.middleware';
import { authMiddleware } from '../middleware/auth.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';
import {
  registerSchema,
  loginSchema,
  googleLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../validators/auth.validator';

const router = Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5 });
// /refresh is session recovery, not a credential-guessing surface — a legit user
// with multiple tabs (each refreshing proactively near token expiry) must not be
// locked out by the strict login limit. Kept higher than authLimiter as
// defense-in-depth; the client also has a circuit-breaker that stops refreshing
// once a 401 proves there is no session.
const refreshLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60 });

router.post('/register', authLimiter, validate(registerSchema), authController.register);
router.post('/login', authLimiter, validate(loginSchema), authController.login);
router.post('/google', authLimiter, validate(googleLoginSchema), authController.googleLogin);
router.post('/forgot-password', resetLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', resetLimiter, validate(resetPasswordSchema), authController.resetPassword);
router.post('/refresh', refreshLimiter, authController.refreshToken);  // lenient limit; reads refreshToken from httpOnly cookie
router.post('/logout', authMiddleware, authController.logout);

export default router;
