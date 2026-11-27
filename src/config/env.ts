import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Load .env file if present
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const booleanFromEnv = (defaultValue: boolean) =>
  z
    .preprocess((val) => {
      if (val === undefined || val === '') {
        return defaultValue;
      }
      if (typeof val === 'string') {
        return val.toLowerCase() === 'true';
      }
      return Boolean(val);
    }, z.boolean())
    .default(defaultValue);

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  JWT_ACCESS_SECRET: z.string().min(32).default('local_dev_jwt_access_secret_key_min_32_chars'),
  JWT_REFRESH_SECRET: z.string().min(32).default('local_dev_jwt_refresh_secret_key_min_32_chars'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:4200,http://localhost:5173,http://localhost:3000'),
  OTP_TTL_SECONDS: z.coerce.number().default(300),
  OTP_MAX_ATTEMPTS: z.coerce.number().default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().default(0),
  OTP_MAX_RESENDS_PER_HOUR: z.coerce.number().default(100),
  OTP_BYPASS_CODE: z.string().default('123456'),
  OTP_EXPOSE_IN_RESPONSE: booleanFromEnv(true),
  OTP_DEV_LOG: booleanFromEnv(true),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('❌ Invalid environment configuration:');
  parsed.error.issues.forEach((issue) => {
    // eslint-disable-next-line no-console
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  });
  process.exit(1);
}

export const config = parsed.data;
export type Config = z.infer<typeof envSchema>;
