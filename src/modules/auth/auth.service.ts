import { LocalUser, memoryStore, OtpPurpose } from '../../store/memory.store';
import { AppError } from '../../utils/AppError';
import { hashToken } from '../../utils/hash';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt';
import { otpService, OtpSendResult } from './otp.service';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export interface VerifyOtpResult {
  verified: boolean;
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  user: LocalUser;
}

export class AuthService {
  /**
   * Generates and dispatches an OTP for local testing (signup or login)
   */
  async sendOtp(
    email: string,
    purpose: OtpPurpose = 'login',
    name?: string,
  ): Promise<OtpSendResult> {
    return otpService.generateAndSendOtp(email, purpose, name);
  }

  /**
   * Invalidates prior OTP and issues a fresh OTP
   */
  async resendOtp(
    email: string,
    purpose: OtpPurpose = 'login',
    name?: string,
  ): Promise<OtpSendResult> {
    let resolvedName = name;
    if (!resolvedName) {
      const prevOtp = memoryStore.findLatestOtp(email, { purpose });
      resolvedName = prevOtp?.name;
    }

    return otpService.generateAndSendOtp(email, purpose, resolvedName);
  }

  /**
   * Verifies OTP (generated or bypass), activates/creates in-memory user, and returns JWT tokens
   */
  async verifyOtp(
    email: string,
    plainOtp: string,
    purpose?: OtpPurpose,
    name?: string,
  ): Promise<VerifyOtpResult> {
    const otpResult = await otpService.verifyOtp(email, plainOtp, purpose);

    let user = memoryStore.findUserByEmail(email);

    if (user) {
      const nextName = name || otpResult.name;
      user =
        memoryStore.updateUser(user.id, {
          isVerified: true,
          ...(nextName ? { name: nextName } : {}),
        }) ?? user;
    } else {
      const fallbackName = email.split('@')[0] || 'User';
      user = memoryStore.createUser({
        name: name || otpResult.name || fallbackName,
        email,
        role: 'user',
        isVerified: true,
      });
    }

    const tokens = this.issueTokens(user);

    return {
      verified: true,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
      user,
    };
  }

  /**
   * Issues a new access/refresh token pair and stores hashed refresh token in memory
   */
  private issueTokens(user: LocalUser): AuthTokens {
    const accessToken = signAccessToken({ id: user.id, email: user.email });
    const { token: refreshToken, expiresAt } = signRefreshToken(user.id);

    const tokenHash = hashToken(refreshToken);
    memoryStore.createRefreshToken(tokenHash, user.id, expiresAt.getTime());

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
    const claims = verifyRefreshToken(incomingRefreshToken);

    const tokenHash = hashToken(incomingRefreshToken);
    const storedToken = memoryStore.findActiveRefreshToken(tokenHash);

    if (!storedToken) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid or revoked refresh token');
    }

    if (Date.now() > storedToken.expiresAt) {
      memoryStore.revokeRefreshToken(tokenHash);
      throw new AppError(401, 'UNAUTHORIZED', 'Refresh token has expired');
    }

    // Rotate token
    memoryStore.revokeRefreshToken(tokenHash);

    const user = memoryStore.findUserById(claims.sub);
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'User not found');
    }

    return this.issueTokens(user);
  }

  /**
   * Revokes refresh token in memory
   */
  async logout(incomingRefreshToken?: string): Promise<void> {
    if (!incomingRefreshToken) {
      return;
    }
    const tokenHash = hashToken(incomingRefreshToken);
    memoryStore.revokeRefreshToken(tokenHash);
  }

  /**
   * Gets authenticated user profile from memory store
   */
  async getCurrentUser(userId: string): Promise<LocalUser> {
    const user = memoryStore.findUserById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return user;
  }
}

export const authService = new AuthService();
