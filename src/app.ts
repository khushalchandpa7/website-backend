import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';
import { config } from './config/env';
import { errorHandler } from './middlewares/error-handler';
import { authRoutes } from './modules/auth/auth.routes';
import { otpRoutes } from './modules/auth/otp.routes';
import { usersRoutes } from './modules/users/users.routes';
import { sendError, sendSuccess } from './utils/response';

export const app: Application = express();

// Security: Disable x-powered-by header
app.disable('x-powered-by');

// Security: Helmet HTTP security headers
app.use(helmet());

// CORS: Allow configured origins and any localhost/127.0.0.1 origin in non-production
const allowedOrigins = config.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const localhostOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin && config.NODE_ENV !== 'production') {
        return callback(null, true);
      }
      if (config.NODE_ENV !== 'production' && origin && localhostOriginPattern.test(origin)) {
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

// Limit JSON payload size
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Parse cookies (used for refresh token)
app.use(cookieParser());

// API Info & Health Check Endpoints
app.get('/', (_req: Request, res: Response) => {
  sendSuccess(res, 200, {
    name: 'Local Testing Backend API',
    mode: 'in-memory',
    endpoints: {
      health: ['GET /health', 'GET /api/v1/health'],
      otp: [
        'POST /api/v1/otp/send',
        'POST /api/v1/otp/verify',
        'POST /api/v1/otp/resend',
        'POST /api/v1/auth/send-otp',
        'POST /api/v1/auth/verify-otp',
        'POST /api/v1/auth/resend-otp',
      ],
      auth: ['POST /api/v1/auth/refresh-token', 'POST /api/v1/auth/logout', 'GET /api/v1/auth/me'],
      users: [
        'GET /api/v1/users',
        'GET /api/v1/users/:id',
        'POST /api/v1/users',
        'PATCH /api/v1/users/:id',
        'PUT /api/v1/users/:id',
        'DELETE /api/v1/users/:id',
      ],
    },
  });
});

const healthHandler = (_req: Request, res: Response) => {
  sendSuccess(res, 200, {
    status: 'ok',
    storage: 'in-memory',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    environment: config.NODE_ENV,
  });
};
app.get('/health', healthHandler);
app.get('/api/v1/health', healthHandler);

// API Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/otp', otpRoutes);
app.use('/api/v1/users', usersRoutes);

// Catch-all 404 handler
app.use((_req: Request, res: Response) => {
  sendError(res, 404, 'NOT_FOUND', 'The requested resource was not found');
});

// Centralized Error Handling Middleware
app.use(errorHandler);
