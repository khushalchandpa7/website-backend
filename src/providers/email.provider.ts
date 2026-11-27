import nodemailer, { Transporter } from 'nodemailer';
import { config } from '../config/env';
import { logger } from '../config/logger';
import { NotificationProvider, NotificationPurpose } from './notification.provider';

export class EmailNotificationProvider implements NotificationProvider {
  private transporter: Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_PORT === 465,
      auth:
        config.SMTP_USER && config.SMTP_PASS
          ? {
              user: config.SMTP_USER,
              pass: config.SMTP_PASS,
            }
          : undefined,
    });
  }

  async send(to: string, otp: string, purpose: NotificationPurpose): Promise<void> {
    const expiryMinutes = Math.floor(config.OTP_TTL_SECONDS / 60);
    const actionText = purpose === 'signup' ? 'create your account' : 'log in to your account';
    const subject =
      purpose === 'signup'
        ? `Your Verification Code for Signup: ${otp}`
        : `Your Login Verification Code: ${otp}`;

    // Plain text content
    const textContent = `Hello,

Your one-time verification code to ${actionText} is:

${otp}

This code is valid for ${expiryMinutes} minutes.

If you didn't request this email, please ignore it or contact support if you suspect unauthorized activity.

Best regards,
The Security Team`;

    // Clean HTML content
    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.6;
      color: #333333;
      margin: 0;
      padding: 0;
      background-color: #f4f6f8;
    }
    .container {
      max-width: 560px;
      margin: 40px auto;
      background: #ffffff;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05);
      border: 1px solid #e1e4e8;
    }
    .header {
      background-color: #1a73e8;
      padding: 24px;
      text-align: center;
      color: #ffffff;
    }
    .header h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 600;
    }
    .body {
      padding: 32px 24px;
    }
    .otp-card {
      background-color: #f8f9fa;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      padding: 20px;
      text-align: center;
      margin: 24px 0;
    }
    .otp-code {
      font-size: 36px;
      font-weight: 700;
      letter-spacing: 6px;
      color: #1a73e8;
      font-family: 'Courier New', Courier, monospace;
    }
    .footer {
      border-top: 1px solid #eeeeee;
      padding: 20px 24px;
      font-size: 13px;
      color: #718096;
      text-align: center;
      background-color: #fafafa;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Security Verification</h1>
    </div>
    <div class="body">
      <p>Hello,</p>
      <p>Please use the following 6-digit verification code to <strong>${actionText}</strong>:</p>
      <div class="otp-card">
        <div class="otp-code">${otp}</div>
      </div>
      <p>This code will expire in <strong>${expiryMinutes} minutes</strong>.</p>
      <p style="color: #64748b; font-size: 14px; margin-top: 24px;">
        Didn't request this code? You can safely ignore this email. No changes will be made to your account.
      </p>
    </div>
    <div class="footer">
      &copy; ${new Date().getFullYear()} Authentication Service. All rights reserved.
    </div>
  </div>
</body>
</html>`;

    // Only log the OTP in development when OTP_DEV_LOG is explicitly true
    if (config.NODE_ENV === 'development' && config.OTP_DEV_LOG) {
      logger.info(
        { email: to, purpose, otp },
        `[DEV ONLY] OTP for ${to} (${purpose}): ${otp}`,
      );
    }

    // Skip actual network call in test environment unless specifically configured
    if (config.NODE_ENV === 'test') {
      return;
    }

    try {
      await this.transporter.sendMail({
        from: config.MAIL_FROM,
        to,
        subject,
        text: textContent,
        html: htmlContent,
      });
      logger.info({ to, purpose }, 'Email notification dispatched successfully');
    } catch (error) {
      logger.error({ error, to, purpose }, 'Failed to deliver email notification via SMTP');
      // In dev mode without real SMTP, we don't block development
      if (config.NODE_ENV === 'production') {
        throw error;
      }
    }
  }
}

export const emailProvider = new EmailNotificationProvider();
