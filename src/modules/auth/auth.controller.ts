import { CookieOptions, Request, Response } from 'express';
import { config } from '../../config/env';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import { authService } from './auth.service';
import { ResendOtpInput, SendOtpInput, VerifyOtpInput } from './auth.schema';

const COOKIE_NAME = 'refreshToken';

function getRefreshTokenCookieOptions(expiresAt: Date): CookieOptions {
  return {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: config.NODE_ENV === 'production' ? 'strict' : 'lax',
    expires: expiresAt,
    path: '/',
  };
}

export class AuthController {
  /**
   * POST /api/v1/auth/send-otp
   */
  async sendOtp(req: Request<unknown, unknown, SendOtpInput>, res: Response): Promise<void> {
    const { email, purpose, name } = req.body;
    const result = await authService.sendOtp(email, purpose, name);

    sendSuccess(
      res,
      200,
      {
        expiresInSeconds: result.expiresInSeconds,
        resendAvailableInSeconds: result.resendAvailableInSeconds,
      },
      'OTP sent',
    );
  }

  /**
   * POST /api/v1/auth/verify-otp
   */
  async verifyOtp(req: Request<unknown, unknown, VerifyOtpInput>, res: Response): Promise<void> {
    const { email, otp, purpose } = req.body;
    const result = await authService.verifyOtp(email, otp, purpose);

    // Set secure httpOnly cookie with refresh token
    res.cookie(
      COOKIE_NAME,
      result.refreshToken,
      getRefreshTokenCookieOptions(result.refreshTokenExpiresAt),
    );

    sendSuccess(res, 200, {
      accessToken: result.accessToken,
      user: result.user,
    });
  }

  /**
   * POST /api/v1/auth/resend-otp
   */
  async resendOtp(req: Request<unknown, unknown, ResendOtpInput>, res: Response): Promise<void> {
    const { email, purpose } = req.body;
    const result = await authService.resendOtp(email, purpose);

    sendSuccess(
      res,
      200,
      {
        expiresInSeconds: result.expiresInSeconds,
        resendAvailableInSeconds: result.resendAvailableInSeconds,
      },
      'OTP sent',
    );
  }

  /**
   * POST /api/v1/auth/refresh-token
   */
  async refreshToken(req: Request, res: Response): Promise<void> {
    const incomingRefreshToken = req.cookies?.[COOKIE_NAME];

    if (!incomingRefreshToken) {
      throw new AppError(401, 'UNAUTHORIZED', 'Refresh token cookie is required');
    }

    const tokens = await authService.refreshTokens(incomingRefreshToken);

    // Set rotated refresh token cookie
    res.cookie(
      COOKIE_NAME,
      tokens.refreshToken,
      getRefreshTokenCookieOptions(tokens.refreshTokenExpiresAt),
    );

    sendSuccess(res, 200, {
      accessToken: tokens.accessToken,
    });
  }

  /**
   * POST /api/v1/auth/logout
   */
  async logout(req: Request, res: Response): Promise<void> {
    const incomingRefreshToken = req.cookies?.[COOKIE_NAME];

    await authService.logout(incomingRefreshToken);

    // Clear refresh token cookie
    res.clearCookie(COOKIE_NAME, {
      httpOnly: true,
      secure: config.NODE_ENV === 'production',
      sameSite: config.NODE_ENV === 'production' ? 'strict' : 'lax',
      path: '/',
    });

    sendSuccess(res, 200, undefined, 'Logged out successfully');
  }

  /**
   * GET /api/v1/auth/me (protected)
   */
  async getMe(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Unauthorized');
    }

    const user = await authService.getCurrentUser(req.user.id);
    sendSuccess(res, 200, { user });
  }
}

export const authController = new AuthController();
