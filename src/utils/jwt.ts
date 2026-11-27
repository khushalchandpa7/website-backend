import jwt, { SignOptions } from 'jsonwebtoken';
import { config } from '../config/env';
import { AppError } from './AppError';

export interface TokenUserPayload {
  id: string;
  email: string;
}

export interface AccessTokenClaims {
  sub: string;
  email: string;
  type: 'access';
}

export interface RefreshTokenClaims {
  sub: string;
  type: 'refresh';
}

const ACCESS_TOKEN_EXPIRY = '15m'; // 15 minutes
export const REFRESH_TOKEN_EXPIRY_DAYS = 7;
const REFRESH_TOKEN_EXPIRY = `${REFRESH_TOKEN_EXPIRY_DAYS}d`; // 7 days

export function signAccessToken(user: TokenUserPayload): string {
  const payload: AccessTokenClaims = {
    sub: user.id,
    email: user.email,
    type: 'access',
  };

  const options: SignOptions = {
    expiresIn: ACCESS_TOKEN_EXPIRY,
  };

  return jwt.sign(payload, config.JWT_ACCESS_SECRET, options);
}

export function signRefreshToken(userId: string): { token: string; expiresAt: Date } {
  const payload: RefreshTokenClaims = {
    sub: userId,
    type: 'refresh',
  };

  const options: SignOptions = {
    expiresIn: REFRESH_TOKEN_EXPIRY,
  };

  const token = jwt.sign(payload, config.JWT_REFRESH_SECRET, options);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  return { token, expiresAt };
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  try {
    const decoded = jwt.verify(token, config.JWT_ACCESS_SECRET) as AccessTokenClaims;
    if (decoded.type !== 'access') {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid token type');
    }
    return decoded;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired access token');
  }
}

export function verifyRefreshToken(token: string): RefreshTokenClaims {
  try {
    const decoded = jwt.verify(token, config.JWT_REFRESH_SECRET) as RefreshTokenClaims;
    if (decoded.type !== 'refresh') {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid token type');
    }
    return decoded;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired refresh token');
  }
}
