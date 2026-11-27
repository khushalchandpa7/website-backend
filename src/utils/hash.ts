import bcrypt from 'bcrypt';
import crypto from 'crypto';

const BCRYPT_SALT_ROUNDS = 10;

/**
 * Hashes an OTP using bcrypt
 */
export async function hashOtp(otp: string): Promise<string> {
  return bcrypt.hash(otp, BCRYPT_SALT_ROUNDS);
}

/**
 * Compares plain text OTP with bcrypt hash
 */
export async function compareOtp(plainOtp: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plainOtp, hash);
}

/**
 * Generates a SHA-256 hash of a token (e.g. refresh token) for safe DB storage
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Normalizes email address by trimming and lowercasing
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Generates a cryptographically secure 6-digit OTP
 */
export function generateSecureOtp(): string {
  // Generates integer between 100000 and 999999 inclusive
  return crypto.randomInt(100000, 1000000).toString();
}
