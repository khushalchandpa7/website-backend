import request from 'supertest';
import { app } from '../src/app';
import { Otp } from '../src/models/otp.model';
import { OtpSendLog } from '../src/models/otp-send-log.model';
import { RefreshToken } from '../src/models/refresh-token.model';
import { User } from '../src/models/user.model';
import { otpService } from '../src/modules/auth/otp.service';
import { NotificationProvider, NotificationPurpose } from '../src/providers/notification.provider';
import { hashOtp } from '../src/utils/hash';
import { signAccessToken } from '../src/utils/jwt';

// Mock Notification Provider to capture dispatched OTPs
const capturedOtps: { to: string; otp: string; purpose: NotificationPurpose }[] = [];

class MockNotificationProvider implements NotificationProvider {
  async send(to: string, otp: string, purpose: NotificationPurpose): Promise<void> {
    capturedOtps.push({ to, otp, purpose });
  }
}

describe('Authentication Module Tests', () => {
  beforeAll(() => {
    otpService.setNotificationProvider(new MockNotificationProvider());
  });

  beforeEach(() => {
    capturedOtps.length = 0;
  });

  describe('Health Check', () => {
    it('GET /health returns 200 with status ok', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ok');
    });

    it('GET /api/v1/health returns 200 with status ok', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ok');
    });
  });

  describe('POST /api/v1/auth/send-otp', () => {
    it('sends OTP for valid signup request', async () => {
      const res = await request(app).post('/api/v1/auth/send-otp').send({
        email: 'alice@example.com',
        purpose: 'signup',
        name: 'Alice Johnson',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('OTP sent');
      expect(res.body.data).toEqual({
        expiresInSeconds: 300,
        resendAvailableInSeconds: 30,
      });

      expect(capturedOtps).toHaveLength(1);
      expect(capturedOtps[0].to).toBe('alice@example.com');
      expect(capturedOtps[0].purpose).toBe('signup');
      expect(capturedOtps[0].otp).toMatch(/^\d{6}$/);

      // Verify OTP is hashed in database, not stored in plaintext
      const otpDoc = await Otp.findOne({ email: 'alice@example.com' });
      expect(otpDoc).toBeTruthy();
      expect(otpDoc?.otpHash).not.toBe(capturedOtps[0].otp);
      expect(otpDoc?.name).toBe('Alice Johnson');
    });

    it('fails when signup purpose lacks a name (validation error)', async () => {
      const res = await request(app).post('/api/v1/auth/send-otp').send({
        email: 'alice@example.com',
        purpose: 'signup',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('prevents user enumeration: returns 200 generic response when signing up with existing verified email without sending OTP', async () => {
      await User.create({
        name: 'Existing User',
        email: 'existing@example.com',
        isVerified: true,
      });

      const res = await request(app).post('/api/v1/auth/send-otp').send({
        email: 'existing@example.com',
        purpose: 'signup',
        name: 'Imposter',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.expiresInSeconds).toBe(300);
      // No OTP should be sent to prevent unsolicited emails
      expect(capturedOtps).toHaveLength(0);
    });

    it('prevents user enumeration: returns 200 generic response when logging in with non-existent email without sending OTP', async () => {
      const res = await request(app).post('/api/v1/auth/send-otp').send({
        email: 'nonexistent@example.com',
        purpose: 'login',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.expiresInSeconds).toBe(300);
      expect(capturedOtps).toHaveLength(0);
    });

    it('sends OTP for valid login request with existing verified user', async () => {
      await User.create({
        name: 'Bob Smith',
        email: 'bob@example.com',
        isVerified: true,
      });

      const res = await request(app).post('/api/v1/auth/send-otp').send({
        email: 'bob@example.com',
        purpose: 'login',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(capturedOtps).toHaveLength(1);
      expect(capturedOtps[0].to).toBe('bob@example.com');
      expect(capturedOtps[0].purpose).toBe('login');
    });
  });

  describe('POST /api/v1/auth/verify-otp', () => {
    it('successfully verifies signup OTP, creates user, issues accessToken and sets httpOnly refresh cookie', async () => {
      // Step 1: Send OTP
      await request(app).post('/api/v1/auth/send-otp').send({
        email: 'carol@example.com',
        purpose: 'signup',
        name: 'Carol White',
      });

      const sentOtp = capturedOtps[0].otp;

      // Step 2: Verify OTP
      const verifyRes = await request(app).post('/api/v1/auth/verify-otp').send({
        email: 'carol@example.com',
        otp: sentOtp,
        purpose: 'signup',
      });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.success).toBe(true);
      expect(verifyRes.body.data.accessToken).toBeDefined();
      expect(verifyRes.body.data.user).toMatchObject({
        name: 'Carol White',
        email: 'carol@example.com',
      });

      // Verify refresh token cookie is set
      const cookies = verifyRes.headers['set-cookie'] as unknown as string[];
      expect(cookies).toBeDefined();
      expect(cookies.some((c) => c.includes('refreshToken=') && c.includes('HttpOnly'))).toBe(true);

      // Verify user created in DB with isVerified = true
      const userInDb = await User.findOne({ email: 'carol@example.com' });
      expect(userInDb).toBeTruthy();
      expect(userInDb?.isVerified).toBe(true);

      // Verify OTP is marked as used
      const otpDoc = await Otp.findOne({ email: 'carol@example.com' });
      expect(otpDoc?.used).toBe(true);
    });

    it('rejects verification if OTP is incorrect and increments attempt counter', async () => {
      await request(app).post('/api/v1/auth/send-otp').send({
        email: 'dan@example.com',
        purpose: 'signup',
        name: 'Dan Brown',
      });

      const res = await request(app).post('/api/v1/auth/verify-otp').send({
        email: 'dan@example.com',
        otp: '000000', // Wrong OTP
        purpose: 'signup',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('OTP_INVALID');
      expect(res.body.error.details.remainingAttempts).toBe(4);

      const otpDoc = await Otp.findOne({ email: 'dan@example.com' });
      expect(otpDoc?.attempts).toBe(1);
    });

    it('invalidates OTP and locks verification after 5 consecutive failed attempts', async () => {
      await request(app).post('/api/v1/auth/send-otp').send({
        email: 'eve@example.com',
        purpose: 'signup',
        name: 'Eve Adams',
      });

      const realOtp = capturedOtps[0].otp;

      // Fail 4 times
      for (let i = 0; i < 4; i++) {
        const failRes = await request(app).post('/api/v1/auth/verify-otp').send({
          email: 'eve@example.com',
          otp: '111111',
          purpose: 'signup',
        });
        expect(failRes.status).toBe(400);
        expect(failRes.body.error.code).toBe('OTP_INVALID');
      }

      // 5th failed attempt -> locks out with OTP_MAX_ATTEMPTS
      const maxRes = await request(app).post('/api/v1/auth/verify-otp').send({
        email: 'eve@example.com',
        otp: '111111',
        purpose: 'signup',
      });

      expect(maxRes.status).toBe(400);
      expect(maxRes.body.error.code).toBe('OTP_MAX_ATTEMPTS');

      // Attempting with real OTP now fails because OTP is marked used/invalidated
      const finalRes = await request(app).post('/api/v1/auth/verify-otp').send({
        email: 'eve@example.com',
        otp: realOtp,
        purpose: 'signup',
      });

      expect(finalRes.status).toBe(400);
      expect(finalRes.body.error.code).toBe('OTP_EXPIRED');
    });

    it('rejects verification if OTP has expired', async () => {
      const email = 'expired@example.com';
      const plainOtp = '123456';
      const otpHash = await hashOtp(plainOtp);

      // Create an already-expired OTP in the database
      await Otp.create({
        email,
        purpose: 'signup',
        name: 'Expired Tester',
        otpHash,
        expiresAt: new Date(Date.now() - 10000), // 10 seconds ago
        attempts: 0,
        used: false,
      });

      const res = await request(app).post('/api/v1/auth/verify-otp').send({
        email,
        otp: plainOtp,
        purpose: 'signup',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('OTP_EXPIRED');
    });

    it('validates purpose at verify time: rejects signup if user already exists', async () => {
      await User.create({
        name: 'Existing Frank',
        email: 'frank@example.com',
        isVerified: true,
      });

      const plainOtp = '654321';
      const otpHash = await hashOtp(plainOtp);
      await Otp.create({
        email: 'frank@example.com',
        purpose: 'signup',
        otpHash,
        expiresAt: new Date(Date.now() + 300000),
        used: false,
      });

      const res = await request(app).post('/api/v1/auth/verify-otp').send({
        email: 'frank@example.com',
        otp: plainOtp,
        purpose: 'signup',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('USER_ALREADY_EXISTS');
    });

    it('validates purpose at verify time: rejects login if user does not exist', async () => {
      const plainOtp = '654321';
      const otpHash = await hashOtp(plainOtp);
      await Otp.create({
        email: 'ghost@example.com',
        purpose: 'login',
        otpHash,
        expiresAt: new Date(Date.now() + 300000),
        used: false,
      });

      const res = await request(app).post('/api/v1/auth/verify-otp').send({
        email: 'ghost@example.com',
        otp: plainOtp,
        purpose: 'login',
      });

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('USER_NOT_FOUND');
    });
  });

  describe('POST /api/v1/auth/resend-otp', () => {
    it('enforces 30-second cooldown between OTP requests and returns 429', async () => {
      const email = 'cooldown@example.com';

      // First send
      const firstRes = await request(app).post('/api/v1/auth/send-otp').send({
        email,
        purpose: 'signup',
        name: 'Cooldown Tester',
      });
      expect(firstRes.status).toBe(200);

      // Immediate resend within 30s -> RATE_LIMITED 429
      const resendRes = await request(app).post('/api/v1/auth/resend-otp').send({
        email,
        purpose: 'signup',
      });

      expect(resendRes.status).toBe(429);
      expect(resendRes.body.success).toBe(false);
      expect(resendRes.body.error.code).toBe('RATE_LIMITED');
      expect(resendRes.body.error.details.retryAfterSeconds).toBeGreaterThan(0);
      expect(resendRes.body.error.details.retryAfterSeconds).toBeLessThanOrEqual(30);
    });

    it('enforces maximum 5 resends per hour per email', async () => {
      const email = 'limit@example.com';
      const now = Date.now();

      // Seed 5 send logs in the database within the past 10 minutes (outside 30s cooldown)
      for (let i = 0; i < 5; i++) {
        await OtpSendLog.create({
          email,
          sentAt: new Date(now - (50 - i * 5) * 1000), // All within 1 hour, separated by >30s
          expiresAt: new Date(now + 3600000),
        });
      }

      // 6th attempt should be blocked by hourly limit
      const res = await request(app).post('/api/v1/auth/resend-otp').send({
        email,
        purpose: 'signup',
      });

      expect(res.status).toBe(429);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('RATE_LIMITED');
      expect(res.body.error.message).toContain('Hourly OTP request limit exceeded');
    });

    it('invalidates previous OTP when resend succeeds', async () => {
      const email = 'resend-success@example.com';

      // 1. Initial send
      await request(app).post('/api/v1/auth/send-otp').send({
        email,
        purpose: 'signup',
        name: 'Resend User',
      });
      const firstOtp = capturedOtps[0].otp;

      // Simulate passage of 35 seconds by shifting the send log in DB
      await OtpSendLog.updateMany({ email }, { sentAt: new Date(Date.now() - 35000) });

      // 2. Resend
      const resendRes = await request(app).post('/api/v1/auth/resend-otp').send({
        email,
        purpose: 'signup',
      });
      expect(resendRes.status).toBe(200);
      const secondOtp = capturedOtps[1].otp;
      expect(secondOtp).not.toBe(firstOtp);

      // Verify the first OTP is now marked as used/invalidated
      const verifyFirstRes = await request(app).post('/api/v1/auth/verify-otp').send({
        email,
        otp: firstOtp,
        purpose: 'signup',
      });
      expect(verifyFirstRes.status).toBe(400);

      // Verify second OTP works
      const verifySecondRes = await request(app).post('/api/v1/auth/verify-otp').send({
        email,
        otp: secondOtp,
        purpose: 'signup',
      });
      expect(verifySecondRes.status).toBe(200);
      expect(verifySecondRes.body.data.user.name).toBe('Resend User');
    });
  });

  describe('POST /api/v1/auth/refresh-token', () => {
    it('rotates refresh token and issues new access token', async () => {
      // 1. Signup and get initial tokens
      await request(app).post('/api/v1/auth/send-otp').send({
        email: 'refresh@example.com',
        purpose: 'signup',
        name: 'Refresh Tester',
      });

      const verifyRes = await request(app).post('/api/v1/auth/verify-otp').send({
        email: 'refresh@example.com',
        otp: capturedOtps[0].otp,
        purpose: 'signup',
      });

      const initialCookie = verifyRes.headers['set-cookie'] as unknown as string[];
      const initialAccessToken = verifyRes.body.data.accessToken;

      // 2. Refresh token call using cookie
      const refreshRes = await request(app)
        .post('/api/v1/auth/refresh-token')
        .set('Cookie', initialCookie);

      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body.success).toBe(true);
      expect(refreshRes.body.data.accessToken).toBeDefined();
      expect(refreshRes.body.data.accessToken).not.toBe(initialAccessToken);

      // Verify new refresh token cookie was set (token rotation)
      const newCookie = refreshRes.headers['set-cookie'] as unknown as string[];
      expect(newCookie).toBeDefined();
      expect(newCookie[0]).not.toBe(initialCookie[0]);

      // 3. Re-using the old refresh token fails (replay attack protection)
      const replayRes = await request(app)
        .post('/api/v1/auth/refresh-token')
        .set('Cookie', initialCookie);
      expect(replayRes.status).toBe(401);
    });

    it('fails when refresh token cookie is missing', async () => {
      const res = await request(app).post('/api/v1/auth/refresh-token');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });
  });

  describe('POST /api/v1/auth/logout', () => {
    it('clears refresh token cookie and revokes token in database', async () => {
      // 1. Login
      await request(app).post('/api/v1/auth/send-otp').send({
        email: 'logout@example.com',
        purpose: 'signup',
        name: 'Logout Tester',
      });

      const verifyRes = await request(app).post('/api/v1/auth/verify-otp').send({
        email: 'logout@example.com',
        otp: capturedOtps[0].otp,
        purpose: 'signup',
      });

      const cookie = verifyRes.headers['set-cookie'] as unknown as string[];

      // 2. Logout
      const logoutRes = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie);

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.message).toBe('Logged out successfully');

      // Verify cookie is cleared (expires in the past or empty)
      const clearedCookies = logoutRes.headers['set-cookie'] as unknown as string[];
      expect(clearedCookies[0]).toContain('refreshToken=;');

      // Verify refresh token revoked in DB
      const tokensInDb = await RefreshToken.find();
      expect(tokensInDb.every((t) => t.revoked === true)).toBe(true);

      // 3. Trying to refresh with the revoked token fails
      const refreshRes = await request(app)
        .post('/api/v1/auth/refresh-token')
        .set('Cookie', cookie);
      expect(refreshRes.status).toBe(401);
    });
  });

  describe('GET /api/v1/auth/me (Protected Route)', () => {
    it('returns user profile when authenticated with valid Bearer token', async () => {
      const user = await User.create({
        name: 'Grace Hopper',
        email: 'grace@example.com',
        isVerified: true,
      });

      const token = signAccessToken({ id: user.id, email: user.email });

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toMatchObject({
        id: user.id,
        name: 'Grace Hopper',
        email: 'grace@example.com',
      });
    });

    it('returns 401 when Authorization header is missing', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 when Bearer token is invalid or corrupted', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer invalid.token.payload');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });
  });
});
