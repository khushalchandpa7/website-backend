import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { authIpRateLimiter } from '../../middlewares/rate-limiters';
import { validate } from '../../middlewares/validate';
import { authController } from './auth.controller';
import { resendOtpSchema, sendOtpSchema, verifyOtpSchema } from './auth.schema';

const router = Router();

// Apply IP-based rate limiting to all authentication routes
router.use(authIpRateLimiter);

// Public Auth Endpoints
router.post(
  '/send-otp',
  validate(sendOtpSchema),
  (req, res, next) => {
    authController.sendOtp(req, res).catch(next);
  },
);

router.post(
  '/verify-otp',
  validate(verifyOtpSchema),
  (req, res, next) => {
    authController.verifyOtp(req, res).catch(next);
  },
);

router.post(
  '/resend-otp',
  validate(resendOtpSchema),
  (req, res, next) => {
    authController.resendOtp(req, res).catch(next);
  },
);

router.post('/refresh-token', (req, res, next) => {
  authController.refreshToken(req, res).catch(next);
});

router.post('/logout', (req, res, next) => {
  authController.logout(req, res).catch(next);
});

// Protected Route: GET /me
router.get('/me', authenticate, (req, res, next) => {
  authController.getMe(req, res).catch(next);
});

export const authRoutes = router;
