import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';
import { config } from './config/env';
import { errorHandler } from './middlewares/error-handler';
import { authRoutes } from './modules/auth/auth.routes';
import { sendError, sendSuccess } from './utils/response';

export const app: Application = express();

// Security: Disable x-powered-by header
app.disable('x-powered-by');

// Security: Helmet HTTP security headers
app.use(helmet());

// Security: Restrict CORS origins with credentials enabled
const allowedOrigins = config.CORS_ORIGINS.split(',').map((origin) => origin.trim());
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, or Postman) in non-production
      if (!origin && config.NODE_ENV !== 'production') {
        return callback(null, true);
      }
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Blocked by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);

// Security: Limit JSON payload size to 10kb
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Parse cookies (used for refresh token)
app.use(cookieParser());

// Health Check Endpoints
const healthHandler = (_req: Request, res: Response) => {
  sendSuccess(res, 200, {
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    environment: config.NODE_ENV,
  });
};
app.get('/health', healthHandler);
app.get('/api/v1/health', healthHandler);

// API Routes
app.use('/api/v1/auth', authRoutes);

// Catch-all 404 handler
app.use((_req: Request, res: Response) => {
  sendError(res, 404, 'NOT_FOUND', 'The requested resource was not found');
});

// Centralized Error Handling Middleware
app.use(errorHandler);
