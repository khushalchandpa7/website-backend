import rateLimit from 'express-rate-limit';
import { sendError } from '../utils/response';

/**
 * Generous IP-based rate limiter for local testing auth/OTP routes
 */
export const authIpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendError(
      res,
      429,
      'RATE_LIMITED',
      'Too many authentication requests from this IP. Please try again later.',
    );
  },
});
