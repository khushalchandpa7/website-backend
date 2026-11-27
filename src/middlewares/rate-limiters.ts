import rateLimit from 'express-rate-limit';
import { sendError } from '../utils/response';

/**
 * IP-based rate limiter for authentication routes
 * Allows 20 requests per 15 minutes per IP address
 */
export const authIpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // Limit each IP to 20 requests per windowMs
  standardHeaders: true, // Return rate limit info in RateLimit-* headers
  legacyHeaders: false, // Disable X-RateLimit-* headers
  handler: (_req, res) => {
    sendError(
      res,
      429,
      'RATE_LIMITED',
      'Too many authentication requests from this IP. Please try again after 15 minutes.',
    );
  },
});
