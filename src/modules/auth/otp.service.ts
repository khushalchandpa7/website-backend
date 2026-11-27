import crypto from 'crypto';
import { config } from '../../config/env';
import { logger } from '../../config/logger';
import { memoryStore, OtpPurpose } from '../../store/memory.store';
import { AppError } from '../../utils/AppError';
import { generateSecureOtp } from '../../utils/hash';

export interface OtpSendResult {
  email: string;
  purpose: OtpPurpose;
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
  otp?: string;
  bypassOtp?: string;
}

export interface OtpVerifyResult {
  matchedBy: 'otp' | 'bypass';
  name?: string;
}

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export class OtpService {
  /**
   * Checks optional cooldown and hourly resend limit
   */
  public checkRateLimits(email: string): void {
    const now = Date.now();
    const oneHourAgo = now - 60 * 60 * 1000;

    if (config.OTP_RESEND_COOLDOWN_SECONDS > 0) {
      const latestLog = memoryStore.getLatestOtpSendLog(email);
      if (latestLog) {
        const elapsedSeconds = Math.floor((now - latestLog.sentAt) / 1000);
        if (elapsedSeconds < config.OTP_RESEND_COOLDOWN_SECONDS) {
          const retryAfterSeconds = config.OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;
          throw new AppError(
            429,
            'RATE_LIMITED',
            `Please wait ${retryAfterSeconds} second(s) before requesting another OTP.`,
            { retryAfterSeconds },
          );
        }
      }
    }

    const hourlyLogs = memoryStore.getOtpSendLogsSince(email, oneHourAgo);
    if (hourlyLogs.length >= config.OTP_MAX_RESENDS_PER_HOUR) {
      const oldestLog = hourlyLogs[0];
      const resetTime = oldestLog.sentAt + 60 * 60 * 1000;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetTime - now) / 1000));

      throw new AppError(
        429,
        'RATE_LIMITED',
        `Hourly OTP request limit exceeded. Please try again in ${Math.ceil(retryAfterSeconds / 60)} minute(s).`,
        { retryAfterSeconds },
      );
    }
  }

  /**
   * Generates a 6-digit OTP, saves it in the in-memory store, and logs it for local testing
   */
  public async generateAndSendOtp(
    email: string,
    purpose: OtpPurpose,
    name?: string,
  ): Promise<OtpSendResult> {
    this.checkRateLimits(email);

    // Invalidate any previous unused OTPs for this email and purpose
    memoryStore.invalidateOtps(email, purpose);

    const plainOtp = generateSecureOtp();
    const expiresAt = Date.now() + config.OTP_TTL_SECONDS * 1000;

    memoryStore.createOtp({
      email,
      purpose,
      otp: plainOtp,
      name,
      expiresAt,
    });

    memoryStore.addOtpSendLog(email);

    if (config.OTP_DEV_LOG) {
      logger.info(
        { email, purpose, otp: plainOtp, bypassOtp: config.OTP_BYPASS_CODE },
        `[LOCAL OTP] ${email} (${purpose}) -> ${plainOtp} (bypass: ${config.OTP_BYPASS_CODE})`,
      );
    }

    const result: OtpSendResult = {
      email,
      purpose,
      expiresInSeconds: config.OTP_TTL_SECONDS,
      resendAvailableInSeconds: config.OTP_RESEND_COOLDOWN_SECONDS,
    };

    if (config.OTP_EXPOSE_IN_RESPONSE) {
      result.otp = plainOtp;
      if (config.OTP_BYPASS_CODE) {
        result.bypassOtp = config.OTP_BYPASS_CODE;
      }
    }

    return result;
  }

  /**
   * Validates submitted OTP against the in-memory store or static local bypass code
   */
  public async verifyOtp(
    email: string,
    plainOtp: string,
    purpose?: OtpPurpose,
  ): Promise<OtpVerifyResult> {
    const otpDoc = memoryStore.findLatestOtp(email, { purpose, onlyUnused: true });

    // Allow static bypass OTP (e.g. 123456) for fast local frontend testing
    if (config.OTP_BYPASS_CODE && timingSafeCompare(plainOtp, config.OTP_BYPASS_CODE)) {
      if (otpDoc) {
        otpDoc.used = true;
      }
      return {
        matchedBy: 'bypass',
        name: otpDoc?.name,
      };
    }

    if (!otpDoc) {
      const anyOtp = memoryStore.findLatestOtp(email, { purpose });
      if (anyOtp && (anyOtp.used || anyOtp.expiresAt < Date.now())) {
        throw new AppError(
          400,
          'OTP_EXPIRED',
          'Verification code has expired or was already used. Please request a new code.',
        );
      }
      throw new AppError(400, 'OTP_INVALID', 'Invalid verification code or no active code found.');
    }

    if (Date.now() > otpDoc.expiresAt) {
      otpDoc.used = true;
      throw new AppError(
        400,
        'OTP_EXPIRED',
        'Verification code has expired. Please request a new code.',
      );
    }

    if (otpDoc.attempts >= config.OTP_MAX_ATTEMPTS) {
      otpDoc.used = true;
      throw new AppError(
        400,
        'OTP_MAX_ATTEMPTS',
        'Maximum verification attempts reached. Please request a new code.',
      );
    }

    const isMatch = timingSafeCompare(plainOtp, otpDoc.otp);

    if (!isMatch) {
      otpDoc.attempts += 1;

      if (otpDoc.attempts >= config.OTP_MAX_ATTEMPTS) {
        otpDoc.used = true;
        throw new AppError(
          400,
          'OTP_MAX_ATTEMPTS',
          'Maximum verification attempts reached. Please request a new code.',
          { remainingAttempts: 0 },
        );
      }

      const remainingAttempts = config.OTP_MAX_ATTEMPTS - otpDoc.attempts;
      throw new AppError(400, 'OTP_INVALID', 'Invalid verification code.', { remainingAttempts });
    }

    otpDoc.used = true;

    return {
      matchedBy: 'otp',
      name: otpDoc.name,
    };
  }
}

export const otpService = new OtpService();
