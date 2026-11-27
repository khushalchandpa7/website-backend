import request from 'supertest';
import { app } from '../src/app';
import { config } from '../src/config/env';
import { memoryStore } from '../src/store/memory.store';
import { signAccessToken } from '../src/utils/jwt';

describe('OTP & Auth API Tests', () => {
  describe('Health & Info', () => {
    it('GET / returns API info', async () => {
      const res = await request(app).get('/');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.mode).toBe('in-memory');
    });

    it('GET /health returns 200 with status ok', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ok');
      expect(res.body.data.storage).toBe('in-memory');
    });

    it('GET /api/v1/health returns 200 with status ok', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ok');
    });
  });

  describe('Send OTP (/api/v1/auth/send-otp and /api/v1/otp/send)', () => {
    it('sends OTP and returns generated otp + bypassOtp in response', async () => {
      const res = await request(app).post('/api/v1/auth/send-otp').send({
        email: 'newuser@example.com',
        purpose: 'signup',
        name: 'New User',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe('OTP sent');
      expect(res.body.data.email).toBe('newuser@example.com');
      expect(res.body.data.purpose).toBe('signup');
      expect(res.body.data.otp).toMatch(/^\d{6}$/);
      expect(res.body.data.bypassOtp).toBe('123456');
    });

    it('works on /api/v1/otp/send with email only (purpose defaults to login)', async () => {
      const res = await request(app).post('/api/v1/otp/send').send({
        email: 'alice@example.com',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.purpose).toBe('login');
      expect(res.body.data.otp).toMatch(/^\d{6}$/);
    });

    it('returns validation error for invalid email', async () => {
      const res = await request(app).post('/api/v1/otp/send').send({
        email: 'not-an-email',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Resend OTP (/api/v1/auth/resend-otp and /api/v1/otp/resend)', () => {
    it('invalidates previous OTP and issues a new one via /api/v1/otp/resend', async () => {
      const firstRes = await request(app).post('/api/v1/otp/send').send({
        email: 'resend@example.com',
        purpose: 'signup',
        name: 'Resend User',
      });
      const firstOtp = firstRes.body.data.otp;

      const resendRes = await request(app).post('/api/v1/otp/resend').send({
        email: 'resend@example.com',
        purpose: 'signup',
      });

      expect(resendRes.status).toBe(200);
      expect(resendRes.body.success).toBe(true);
      expect(resendRes.body.message).toBe('OTP resent');
      expect(resendRes.body.data.otp).toMatch(/^\d{6}$/);

      // Old OTP should no longer verify if it differs from the new OTP
      if (firstOtp !== resendRes.body.data.otp && firstOtp !== '123456') {
        const verifyOld = await request(app).post('/api/v1/otp/verify').send({
          email: 'resend@example.com',
          otp: firstOtp,
          purpose: 'signup',
        });
        expect(verifyOld.status).toBe(400);
      }

      // New OTP should verify and preserve the name from the initial send
      const verifyNew = await request(app).post('/api/v1/otp/verify').send({
        email: 'resend@example.com',
        otp: resendRes.body.data.otp,
        purpose: 'signup',
      });
      expect(verifyNew.status).toBe(200);
      expect(verifyNew.body.data.verified).toBe(true);
      expect(verifyNew.body.data.user.name).toBe('Resend User');
    });

    it('enforces cooldown when OTP_RESEND_COOLDOWN_SECONDS > 0', async () => {
      const originalCooldown = config.OTP_RESEND_COOLDOWN_SECONDS;
      config.OTP_RESEND_COOLDOWN_SECONDS = 30;

      try {
        const first = await request(app).post('/api/v1/auth/send-otp').send({
          email: 'cooldown@example.com',
        });
        expect(first.status).toBe(200);

        const second = await request(app).post('/api/v1/auth/resend-otp').send({
          email: 'cooldown@example.com',
        });
        expect(second.status).toBe(429);
        expect(second.body.error.code).toBe('RATE_LIMITED');
      } finally {
        config.OTP_RESEND_COOLDOWN_SECONDS = originalCooldown;
      }
    });
  });

  describe('Verify OTP (/api/v1/auth/verify-otp and /api/v1/otp/verify)', () => {
    it('verifies using generated OTP, creates user, and returns accessToken + refresh cookie', async () => {
      const sendRes = await request(app).post('/api/v1/auth/send-otp').send({
        email: 'fresh@example.com',
        purpose: 'signup',
        name: 'Fresh User',
      });

      const verifyRes = await request(app).post('/api/v1/auth/verify-otp').send({
        email: 'fresh@example.com',
        otp: sendRes.body.data.otp,
        purpose: 'signup',
      });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.success).toBe(true);
      expect(verifyRes.body.data.verified).toBe(true);
      expect(verifyRes.body.data.accessToken).toBeDefined();
      expect(verifyRes.body.data.user.email).toBe('fresh@example.com');
      expect(verifyRes.body.data.user.name).toBe('Fresh User');
      expect(verifyRes.body.data.user.isVerified).toBe(true);
      expect(verifyRes.headers['set-cookie']).toBeDefined();
    });

    it('verifies using static bypass OTP 123456 on /api/v1/otp/verify', async () => {
      const verifyRes = await request(app).post('/api/v1/otp/verify').send({
        email: 'alice@example.com',
        otp: '123456',
      });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.success).toBe(true);
      expect(verifyRes.body.data.verified).toBe(true);
      expect(verifyRes.body.data.user.id).toBe('user_1');
      expect(verifyRes.body.data.accessToken).toBeDefined();
    });

    it('tracks wrong OTP attempts and locks after max attempts', async () => {
      const sendRes = await request(app).post('/api/v1/otp/send').send({
        email: 'attempts@example.com',
      });
      const wrongOtp = sendRes.body.data.otp === '999999' ? '888888' : '999999';

      for (let i = 1; i <= 4; i += 1) {
        const res = await request(app).post('/api/v1/otp/verify').send({
          email: 'attempts@example.com',
          otp: wrongOtp,
        });
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('OTP_INVALID');
        expect(res.body.error.details.remainingAttempts).toBe(5 - i);
      }

      const finalRes = await request(app).post('/api/v1/otp/verify').send({
        email: 'attempts@example.com',
        otp: wrongOtp,
      });
      expect(finalRes.status).toBe(400);
      expect(finalRes.body.error.code).toBe('OTP_MAX_ATTEMPTS');
    });
  });

  describe('Auth Session (/me, /refresh-token, /logout)', () => {
    it('GET /api/v1/auth/me returns authenticated user', async () => {
      const user = memoryStore.findUserById('user_1')!;
      const token = signAccessToken({ id: user.id, email: user.email });

      const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe('alice@example.com');
    });

    it('rotates refresh token and clears it on logout', async () => {
      const verifyRes = await request(app).post('/api/v1/auth/verify-otp').send({
        email: 'bob@example.com',
        otp: '123456',
      });

      const cookies = verifyRes.headers['set-cookie'];
      expect(cookies).toBeDefined();

      const refreshRes = await request(app)
        .post('/api/v1/auth/refresh-token')
        .set('Cookie', cookies);

      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body.data.accessToken).toBeDefined();

      const logoutRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Cookie', refreshRes.headers['set-cookie']);

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.message).toBe('Logged out successfully');
    });
  });
});
