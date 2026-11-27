import { memoryStore } from '../src/store/memory.store';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_at_least_32_characters_long';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_at_least_32_characters_long';
process.env.OTP_RESEND_COOLDOWN_SECONDS = '0';
process.env.OTP_MAX_RESENDS_PER_HOUR = '100';
process.env.OTP_MAX_ATTEMPTS = '5';
process.env.OTP_TTL_SECONDS = '300';
process.env.OTP_BYPASS_CODE = '123456';
process.env.OTP_EXPOSE_IN_RESPONSE = 'true';
process.env.OTP_DEV_LOG = 'false';

beforeEach(() => {
  memoryStore.reset(true);
});
