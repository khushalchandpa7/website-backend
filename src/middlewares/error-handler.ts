import { ErrorRequestHandler } from 'express';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { AppError } from '../utils/AppError';
import { sendError } from '../utils/response';

// Central error handling middleware
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // Handle AppError
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err }, err.message);
    } else {
      logger.warn({ code: err.code, message: err.message, details: err.details }, 'Client error');
    }

    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  // Handle Body-parser / Express syntax error (invalid JSON payload)
  if (err instanceof SyntaxError && 'status' in err && (err as { status: number }).status === 400) {
    sendError(res, 400, 'VALIDATION_ERROR', 'Invalid JSON syntax in request body');
    return;
  }

  // Unhandled / Internal Server Error
  logger.error({ err }, 'Unhandled Internal Server Error');

  const message =
    config.NODE_ENV === 'production'
      ? 'An unexpected internal server error occurred.'
      : err.message || 'Internal server error';

  const details = config.NODE_ENV !== 'production' ? { stack: err.stack } : undefined;

  sendError(res, 500, 'INTERNAL_ERROR', message, details);
};
