import mongoose from 'mongoose';
import { config } from './env';
import { logger } from './logger';

export async function connectDB(uri: string = config.MONGODB_URI): Promise<typeof mongoose> {
  try {
    mongoose.set('strictQuery', true);
    const conn = await mongoose.connect(uri);
    logger.info(`✅ Connected to MongoDB: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    logger.error({ error }, '❌ MongoDB connection error');
    throw error;
  }
}

export async function disconnectDB(): Promise<void> {
  try {
    await mongoose.connection.close();
    logger.info('MongoDB disconnected');
  } catch (error) {
    logger.error({ error }, 'Error disconnecting MongoDB');
  }
}
