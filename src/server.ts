import http from 'http';
import { app } from './app';
import { connectDB, disconnectDB } from './config/db';
import { config } from './config/env';
import { logger } from './config/logger';

let server: http.Server;

async function bootstrap() {
  try {
    // 1. Connect to Database
    await connectDB();

    // 2. Start HTTP server
    server = app.listen(config.PORT, () => {
      logger.info(
        `🚀 Authentication server running on port ${config.PORT} [Environment: ${config.NODE_ENV}]`,
      );
    });
  } catch (error) {
    logger.error({ error }, '❌ Failed to bootstrap server');
    process.exit(1);
  }
}

// Graceful shutdown helper
async function gracefulShutdown(signal: string) {
  logger.info(`Received ${signal}. Starting graceful shutdown...`);

  if (server) {
    server.close(async () => {
      logger.info('HTTP server closed.');
      await disconnectDB();
      logger.info('Process terminated gracefully.');
      process.exit(0);
    });

    // Force close after 10 seconds if graceful shutdown hangs
    setTimeout(() => {
      logger.error('Forced shutdown after timeout.');
      process.exit(1);
    }, 10000).unref();
  } else {
    process.exit(0);
  }
}

// Process signal listeners
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled Promise Rejection');
});

process.on('uncaughtException', (error) => {
  logger.error({ error }, 'Uncaught Exception');
  process.exit(1);
});

// Start the server
bootstrap();
