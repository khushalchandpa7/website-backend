import http from 'http';
import { app } from './app';
import { config } from './config/env';
import { logger } from './config/logger';
import { memoryStore } from './store/memory.store';

let server: http.Server;

function bootstrap(): void {
  try {
    const seededUsers = memoryStore.listUsers();

    server = app.listen(config.PORT, () => {
      logger.info(
        `🚀 Local API server running on http://localhost:${config.PORT} [Environment: ${config.NODE_ENV}, Storage: in-memory, Seeded Users: ${seededUsers.length}]`,
      );
      if (config.OTP_BYPASS_CODE) {
        logger.info(`🔑 Static bypass OTP enabled: ${config.OTP_BYPASS_CODE}`);
      }
    });
  } catch (error) {
    logger.error({ error }, '❌ Failed to bootstrap server');
    process.exit(1);
  }
}

function gracefulShutdown(signal: string): void {
  logger.info(`Received ${signal}. Starting graceful shutdown...`);

  if (server) {
    server.close(() => {
      logger.info('HTTP server closed.');
      process.exit(0);
    });

    setTimeout(() => {
      logger.error('Forced shutdown after timeout.');
      process.exit(1);
    }, 10000).unref();
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled Promise Rejection');
});

process.on('uncaughtException', (error) => {
  logger.error({ error }, 'Uncaught Exception');
  process.exit(1);
});

bootstrap();
