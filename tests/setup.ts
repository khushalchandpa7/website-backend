import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongoServer: MongoMemoryServer;

// Set 3 minutes timeout for test hooks and tests
jest.setTimeout(180000);

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_at_least_32_characters_long';
  process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_at_least_32_characters_long';
  process.env.OTP_RESEND_COOLDOWN_SECONDS = '30';
  process.env.OTP_MAX_RESENDS_PER_HOUR = '5';
  process.env.OTP_MAX_ATTEMPTS = '5';
  process.env.OTP_TTL_SECONDS = '300';
  process.env.OTP_DEV_LOG = 'false';

  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();

  await mongoose.connect(uri);
}, 180000);

afterEach(async () => {
  if (mongoose.connection.db) {
    const collections = await mongoose.connection.db.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
}, 30000);
