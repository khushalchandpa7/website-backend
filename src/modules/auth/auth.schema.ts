import { z } from 'zod';
import { normalizeEmail } from '../../utils/hash';

const purposeSchema = z.enum(['signup', 'login']);

export const sendOtpSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .email('Invalid email address')
      .transform(normalizeEmail),
    purpose: purposeSchema.default('login'),
    name: z.string().trim().optional(),
  }),
});

export const verifyOtpSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .email('Invalid email address')
      .transform(normalizeEmail),
    otp: z
      .string({ required_error: 'OTP is required' })
      .regex(/^\d{6}$/, 'OTP must be exactly 6 numeric digits'),
    purpose: purposeSchema.optional(),
    name: z.string().trim().optional(),
  }),
});

export const resendOtpSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .email('Invalid email address')
      .transform(normalizeEmail),
    purpose: purposeSchema.default('login'),
    name: z.string().trim().optional(),
  }),
});

export type SendOtpInput = z.infer<typeof sendOtpSchema>['body'];
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>['body'];
export type ResendOtpInput = z.infer<typeof resendOtpSchema>['body'];
