import { Router } from 'express';
import { authIpRateLimiter } from '../../middlewares/rate-limiters';
import { validate } from '../../middlewares/validate';
import { authController } from './auth.controller';
import { resendOtpSchema, sendOtpSchema, verifyOtpSchema } from './auth.schema';

const router = Router();

router.use(authIpRateLimiter);

router.post('/send', validate(sendOtpSchema), (req, res, next) => {
  authController.sendOtp(req, res).catch(next);
});

router.post('/verify', validate(verifyOtpSchema), (req, res, next) => {
  authController.verifyOtp(req, res).catch(next);
});

router.post('/resend', validate(resendOtpSchema), (req, res, next) => {
  authController.resendOtp(req, res).catch(next);
});

export const otpRoutes = router;
