import crypto from 'crypto';
import { normalizeEmail } from '../utils/hash';

export type OtpPurpose = 'signup' | 'login';
export type UserRole = 'admin' | 'user';

export interface LocalUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LocalOtpRecord {
  id: string;
  email: string;
  purpose: OtpPurpose;
  otp: string;
  name?: string;
  expiresAt: number;
  attempts: number;
  used: boolean;
  createdAt: number;
}

export interface LocalOtpSendLog {
  email: string;
  sentAt: number;
}

export interface LocalRefreshToken {
  userId: string;
  tokenHash: string;
  expiresAt: number;
  revoked: boolean;
}

const SEEDED_USERS: Omit<LocalUser, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'user_1',
    name: 'Alice Johnson',
    email: 'alice@example.com',
    phone: '+15550101',
    role: 'admin',
    isVerified: true,
  },
  {
    id: 'user_2',
    name: 'Bob Smith',
    email: 'bob@example.com',
    phone: '+15550102',
    role: 'user',
    isVerified: true,
  },
  {
    id: 'user_3',
    name: 'Charlie Davis',
    email: 'charlie@example.com',
    phone: '+15550103',
    role: 'user',
    isVerified: false,
  },
];

/**
 * In-memory data store for standalone local API testing (no external DB required).
 */
export class MemoryStore {
  private users = new Map<string, LocalUser>();
  private otps: LocalOtpRecord[] = [];
  private otpSendLogs: LocalOtpSendLog[] = [];
  private refreshTokens = new Map<string, LocalRefreshToken>();
  private userSeq = 4;

  constructor() {
    this.seed();
  }

  /**
   * Resets all in-memory collections and optionally re-seeds sample users.
   */
  public reset(withSeed = true): void {
    this.users.clear();
    this.otps = [];
    this.otpSendLogs = [];
    this.refreshTokens.clear();
    this.userSeq = 1;

    if (withSeed) {
      this.seed();
    }
  }

  /**
   * Populates default sample users for immediate local frontend testing.
   */
  public seed(): void {
    const now = new Date().toISOString();
    for (const seedUser of SEEDED_USERS) {
      if (!this.users.has(seedUser.id)) {
        this.users.set(seedUser.id, {
          ...seedUser,
          email: normalizeEmail(seedUser.email),
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    this.userSeq = Math.max(this.userSeq, SEEDED_USERS.length + 1);
  }

  // -------------------- Users --------------------

  public listUsers(filters?: {
    search?: string;
    role?: UserRole;
    isVerified?: boolean;
  }): LocalUser[] {
    let result = Array.from(this.users.values());

    if (filters?.role) {
      result = result.filter((u) => u.role === filters.role);
    }

    if (filters?.isVerified !== undefined) {
      result = result.filter((u) => u.isVerified === filters.isVerified);
    }

    if (filters?.search) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.phone && u.phone.toLowerCase().includes(q)),
      );
    }

    return result.map((u) => ({ ...u }));
  }

  public findUserById(id: string): LocalUser | undefined {
    const user = this.users.get(id);
    return user ? { ...user } : undefined;
  }

  public findUserByEmail(email: string): LocalUser | undefined {
    const normalized = normalizeEmail(email);
    for (const user of this.users.values()) {
      if (user.email === normalized) {
        return { ...user };
      }
    }
    return undefined;
  }

  public createUser(input: {
    name: string;
    email: string;
    phone?: string;
    role?: UserRole;
    isVerified?: boolean;
  }): LocalUser {
    const now = new Date().toISOString();
    const id = `user_${this.userSeq++}`;
    const user: LocalUser = {
      id,
      name: input.name.trim(),
      email: normalizeEmail(input.email),
      phone: input.phone?.trim(),
      role: input.role ?? 'user',
      isVerified: input.isVerified ?? false,
      createdAt: now,
      updatedAt: now,
    };

    this.users.set(id, user);
    return { ...user };
  }

  public updateUser(
    id: string,
    updates: Partial<Pick<LocalUser, 'name' | 'email' | 'phone' | 'role' | 'isVerified'>>,
  ): LocalUser | undefined {
    const existing = this.users.get(id);
    if (!existing) {
      return undefined;
    }

    const updated: LocalUser = {
      ...existing,
      ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
      ...(updates.email !== undefined ? { email: normalizeEmail(updates.email) } : {}),
      ...(updates.phone !== undefined ? { phone: updates.phone.trim() } : {}),
      ...(updates.role !== undefined ? { role: updates.role } : {}),
      ...(updates.isVerified !== undefined ? { isVerified: updates.isVerified } : {}),
      updatedAt: new Date().toISOString(),
    };

    this.users.set(id, updated);
    return { ...updated };
  }

  public deleteUser(id: string): boolean {
    return this.users.delete(id);
  }

  // -------------------- OTPs --------------------

  public invalidateOtps(email: string, purpose?: OtpPurpose): void {
    const normalized = normalizeEmail(email);
    for (const otp of this.otps) {
      if (otp.email === normalized && !otp.used && (!purpose || otp.purpose === purpose)) {
        otp.used = true;
      }
    }
  }

  public createOtp(input: {
    email: string;
    purpose: OtpPurpose;
    otp: string;
    name?: string;
    expiresAt: number;
  }): LocalOtpRecord {
    const record: LocalOtpRecord = {
      id: crypto.randomUUID(),
      email: normalizeEmail(input.email),
      purpose: input.purpose,
      otp: input.otp,
      name: input.name,
      expiresAt: input.expiresAt,
      attempts: 0,
      used: false,
      createdAt: Date.now(),
    };

    this.otps.push(record);
    return record;
  }

  public findLatestOtp(
    email: string,
    options?: { purpose?: OtpPurpose; onlyUnused?: boolean },
  ): LocalOtpRecord | undefined {
    const normalized = normalizeEmail(email);
    for (let i = this.otps.length - 1; i >= 0; i -= 1) {
      const item = this.otps[i];
      if (item.email !== normalized) continue;
      if (options?.purpose && item.purpose !== options.purpose) continue;
      if (options?.onlyUnused && item.used) continue;
      return item;
    }
    return undefined;
  }

  // -------------------- OTP Send Logs --------------------

  public addOtpSendLog(email: string): void {
    const normalized = normalizeEmail(email);
    this.otpSendLogs.push({
      email: normalized,
      sentAt: Date.now(),
    });
  }

  public getLatestOtpSendLog(email: string): LocalOtpSendLog | undefined {
    const normalized = normalizeEmail(email);
    for (let i = this.otpSendLogs.length - 1; i >= 0; i -= 1) {
      if (this.otpSendLogs[i].email === normalized) {
        return this.otpSendLogs[i];
      }
    }
    return undefined;
  }

  public getOtpSendLogsSince(email: string, sinceMs: number): LocalOtpSendLog[] {
    const normalized = normalizeEmail(email);
    return this.otpSendLogs.filter((log) => log.email === normalized && log.sentAt >= sinceMs);
  }

  // -------------------- Refresh Tokens --------------------

  public createRefreshToken(tokenHash: string, userId: string, expiresAt: number): void {
    this.refreshTokens.set(tokenHash, {
      userId,
      tokenHash,
      expiresAt,
      revoked: false,
    });
  }

  public findActiveRefreshToken(tokenHash: string): LocalRefreshToken | undefined {
    const record = this.refreshTokens.get(tokenHash);
    if (!record || record.revoked) {
      return undefined;
    }
    return record;
  }

  public revokeRefreshToken(tokenHash: string): void {
    const record = this.refreshTokens.get(tokenHash);
    if (record) {
      record.revoked = true;
    }
  }
}

export const memoryStore = new MemoryStore();
