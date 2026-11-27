import { config } from '../../config/env';
import { IUser, User } from '../../models/user.model';
import { Otp, OtpPurpose } from '../../models/otp.model';
import { RefreshToken } from '../../models/refresh-token.model';
import { AppError } from '../../utils/AppError';
import { hashToken } from '../../utils/hash';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt';
import { otpService, OtpSendResult } from './otp.service';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export interface AuthUserResponse {
  id: string;
  name: string;
  email: string;
}

export interface VerifyOtpResult {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  user: AuthUserResponse;
}

export class AuthService {
  /**
   * Handles sending OTP for signup and login
   * Prevents user enumeration by returning a generic success response
   */
  async sendOtp(email: string, purpose: OtpPurpose, name?: string): Promise<OtpSendResult> {
    const existingUser = await User.findOne({ email });

    // Anti-enumeration: Check user existence according to purpose
    if (purpose === 'signup' && existingUser && existingUser.isVerified) {
      // User already exists. Still enforce rate limits to prevent email spamming
      await otpService.checkRateLimits(email);
      // Return generic success without sending real signup OTP
      return {
        expiresInSeconds: config.OTP_TTL_SECONDS,
        resendAvailableInSeconds: config.OTP_RESEND_COOLDOWN_SECONDS,
      };
    }

    if (purpose === 'login' && !existingUser) {
      // User does not exist. Still enforce rate limits
      await otpService.checkRateLimits(email);
      // Return generic success without revealing non-existence
      return {
        expiresInSeconds: config.OTP_TTL_SECONDS,
        resendAvailableInSeconds: config.OTP_RESEND_COOLDOWN_SECONDS,
      };
    }

    // Valid request: generate, store, and dispatch OTP
    return otpService.generateAndSendOtp(email, purpose, name);
  }

  /**
   * Handles resending OTP
   * Invalidates previous OTP and generates a new one while enforcing cooldown and limits
   */
  async resendOtp(email: string, purpose: OtpPurpose): Promise<OtpSendResult> {
    const existingUser = await User.findOne({ email });

    if (purpose === 'signup' && existingUser && existingUser.isVerified) {
      await otpService.checkRateLimits(email);
      return {
        expiresInSeconds: config.OTP_TTL_SECONDS,
        resendAvailableInSeconds: config.OTP_RESEND_COOLDOWN_SECONDS,
      };
    }

    if (purpose === 'login' && !existingUser) {
      await otpService.checkRateLimits(email);
      return {
        expiresInSeconds: config.OTP_TTL_SECONDS,
        resendAvailableInSeconds: config.OTP_RESEND_COOLDOWN_SECONDS,
      };
    }

    // If purpose is signup, retrieve name from last OTP record if possible
    let name: string | undefined;
    if (purpose === 'signup') {
      const prevDoc = await Otp.findOne({ email, purpose: 'signup' }).sort({ createdAt: -1 });
      name = prevDoc?.name;
    }

    return otpService.generateAndSendOtp(email, purpose, name);
  }

  /**
   * Verifies submitted OTP, creates or fetches user, and issues authentication tokens
   */
  async verifyOtp(email: string, plainOtp: string, purpose: OtpPurpose): Promise<VerifyOtpResult> {
    const existingUser = await User.findOne({ email });

    // Validate purpose against actual user state at verify time
    if (purpose === 'signup') {
      if (existingUser && existingUser.isVerified) {
        throw new AppError(
          400,
          'USER_ALREADY_EXISTS',
          'An account with this email already exists. Please log in.',
        );
      }
    } else if (purpose === 'login') {
      if (!existingUser) {
        throw new AppError(
          404,
          'USER_NOT_FOUND',
          'No account found with this email. Please sign up first.',
        );
      }
    }

    // Verify OTP code
    const otpDoc = await otpService.verifyOtp(email, plainOtp, purpose);

    // Create or update user
    let user: IUser;

    if (purpose === 'signup') {
      if (existingUser) {
        // User started registration earlier but wasn't verified
        existingUser.isVerified = true;
        if (otpDoc.name) existingUser.name = otpDoc.name;
        user = await existingUser.save();
      } else {
        user = await User.create({
          name: otpDoc.name || 'User',
          email,
          isVerified: true,
        });
      }
    } else {
      user = existingUser!;
      if (!user.isVerified) {
        user.isVerified = true;
        await user.save();
      }
    }

    // Issue tokens
    const tokens = await this.issueTokens(user);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    };
  }

  /**
   * Issues a new access token and refresh token, persisting the hashed refresh token
   */
  private async issueTokens(user: IUser): Promise<AuthTokens> {
    const accessToken = signAccessToken({ id: user.id, email: user.email });
    const { token: refreshToken, expiresAt } = signRefreshToken(user.id);

    const tokenHash = hashToken(refreshToken);

    await RefreshToken.create({
      userId: user._id,
      tokenHash,
      expiresAt,
      revoked: false,
    });

    return {
      accessToken,
      refreshToken,
      refreshTokenExpiresAt: expiresAt,
    };
  }

  /**
   * Refreshes access token and rotates the refresh token
   */
  async refreshTokens(incomingRefreshToken: string): Promise<AuthTokens> {
    // 1. Verify token signature and claims
    const claims = verifyRefreshToken(incomingRefreshToken);

    // 2. Hash incoming token and look up active record in database
    const tokenHash = hashToken(incomingRefreshToken);
    const storedToken = await RefreshToken.findOne({ tokenHash, revoked: false });

    if (!storedToken) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid or revoked refresh token');
    }

    if (Date.now() > storedToken.expiresAt.getTime()) {
      storedToken.revoked = true;
      await storedToken.save();
      throw new AppError(401, 'UNAUTHORIZED', 'Refresh token has expired');
    }

    // 3. Revoke current refresh token (Token Rotation)
    storedToken.revoked = true;
    await storedToken.save();

    // 4. Verify user still exists
    const user = await User.findById(claims.sub);
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'User not found');
    }

    // 5. Issue brand new token pair
    return this.issueTokens(user);
  }

  /**
   * Revokes refresh token in database (Server-side logout)
   */
  async logout(incomingRefreshToken?: string): Promise<void> {
    if (!incomingRefreshToken) {
      return;
    }

    const tokenHash = hashToken(incomingRefreshToken);
    await RefreshToken.updateMany({ tokenHash }, { revoked: true });
  }

  /**
   * Gets authenticated user profile
   */
  async getCurrentUser(userId: string): Promise<AuthUserResponse> {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError(404, 'NOT_FOUND', 'User not found');
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
    };
  }
}

export const authService = new AuthService();
