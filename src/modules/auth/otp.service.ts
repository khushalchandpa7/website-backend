import { config } from '../../config/env';
import { IOtp, Otp, OtpPurpose } from '../../models/otp.model';
import { OtpSendLog } from '../../models/otp-send-log.model';
import { NotificationProvider } from '../../providers/notification.provider';
import { emailProvider } from '../../providers/email.provider';
import { AppError } from '../../utils/AppError';
import { compareOtp, generateSecureOtp, hashOtp } from '../../utils/hash';

export interface OtpSendResult {
  expiresInSeconds: number;
  resendAvailableInSeconds: number;
}

export class OtpService {
  private notificationProvider: NotificationProvider;

  constructor(provider: NotificationProvider = emailProvider) {
    this.notificationProvider = provider;
  }

  /**
   * Sets custom notification provider (useful for testing or switching to SMS)
   */
  public setNotificationProvider(provider: NotificationProvider): void {
    this.notificationProvider = provider;
  }

  /**
   * Checks cooldown (30s) and hourly resend limit (5/hr)
   */
  public async checkRateLimits(email: string): Promise<void> {
    const now = Date.now();
    const oneHourAgo = new Date(now - 60 * 60 * 1000);

    // 1. Check cooldown from the most recent send
    const latestLog = await OtpSendLog.findOne({ email }).sort({ sentAt: -1 });

    if (latestLog) {
      const elapsedSeconds = Math.floor((now - latestLog.sentAt.getTime()) / 1000);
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

    // 2. Check hourly limit
    const hourlyLogs = await OtpSendLog.find({
      email,
      sentAt: { $gte: oneHourAgo },
    }).sort({ sentAt: 1 });

    if (hourlyLogs.length >= config.OTP_MAX_RESENDS_PER_HOUR) {
      const oldestLog = hourlyLogs[0];
      const resetTime = oldestLog.sentAt.getTime() + 60 * 60 * 1000;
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
   * Records a send log entry for rate limit tracking
   */
  private async recordSendLog(email: string): Promise<void> {
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour TTL
    await OtpSendLog.create({
      email,
      sentAt: new Date(),
      expiresAt,
    });
  }

  /**
   * Generates a new OTP, stores its bcrypt hash, and dispatches it via notification provider
   */
  public async generateAndSendOtp(
    email: string,
    purpose: OtpPurpose,
    name?: string,
  ): Promise<OtpSendResult> {
    // 1. Enforce cooldown and hourly limit
    await this.checkRateLimits(email);

    // 2. Invalidate any existing unused OTPs for this email and purpose
    await Otp.updateMany({ email, purpose, used: false }, { used: true });

    // 3. Generate secure 6-digit OTP
    const plainOtp = generateSecureOtp();
    const otpHash = await hashOtp(plainOtp);

    // 4. Save to database
    const expiresAt = new Date(Date.now() + config.OTP_TTL_SECONDS * 1000);
    await Otp.create({
      email,
      purpose,
      otpHash,
      name,
      expiresAt,
      attempts: 0,
      used: false,
    });

    // 5. Record send log for rate limiting
    await this.recordSendLog(email);

    // 6. Deliver OTP notification
    await this.notificationProvider.send(email, plainOtp, purpose);

    return {
      expiresInSeconds: config.OTP_TTL_SECONDS,
      resendAvailableInSeconds: config.OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  /**
   * Validates submitted OTP against the latest active OTP record in database
   */
  public async verifyOtp(email: string, plainOtp: string, purpose: OtpPurpose): Promise<IOtp> {
    // Find the latest OTP record for this email and purpose
    const otpDoc = await Otp.findOne({ email, purpose, used: false }).sort({ createdAt: -1 });

    if (!otpDoc) {
      // Check if an expired or already used OTP exists to give a more helpful error
      const anyOtp = await Otp.findOne({ email, purpose }).sort({ createdAt: -1 });
      if (anyOtp && (anyOtp.used || anyOtp.expiresAt.getTime() < Date.now())) {
        throw new AppError(
          400,
          'OTP_EXPIRED',
          'Verification code has expired or was already used. Please request a new code.',
        );
      }
      throw new AppError(400, 'OTP_INVALID', 'Invalid verification code or no active code found.');
    }

    // Check expiry
    if (Date.now() > otpDoc.expiresAt.getTime()) {
      otpDoc.used = true;
      await otpDoc.save();
      throw new AppError(
        400,
        'OTP_EXPIRED',
        'Verification code has expired. Please request a new code.',
      );
    }

    // Check max attempts already reached
    if (otpDoc.attempts >= config.OTP_MAX_ATTEMPTS) {
      otpDoc.used = true;
      await otpDoc.save();
      throw new AppError(
        400,
        'OTP_MAX_ATTEMPTS',
        'Maximum verification attempts reached. Please request a new code.',
      );
    }

    // Compare OTP constant-time using bcrypt
    const isMatch = await compareOtp(plainOtp, otpDoc.otpHash);

    if (!isMatch) {
      otpDoc.attempts += 1;

      if (otpDoc.attempts >= config.OTP_MAX_ATTEMPTS) {
        otpDoc.used = true;
        await otpDoc.save();
        throw new AppError(
          400,
          'OTP_MAX_ATTEMPTS',
          'Maximum verification attempts reached. Please request a new code.',
          { remainingAttempts: 0 },
        );
      }

      await otpDoc.save();
      const remainingAttempts = config.OTP_MAX_ATTEMPTS - otpDoc.attempts;
      throw new AppError(400, 'OTP_INVALID', 'Invalid verification code.', { remainingAttempts });
    }

    // Verification succeeded: mark OTP as used
    otpDoc.used = true;
    await otpDoc.save();

    return otpDoc;
  }
}

export const otpService = new OtpService();
