import { z } from 'zod';
import { normalizeEmail } from '../../utils/hash';

export const sendOtpSchema = z.object({
  body: z
    .object({
      email: z
        .string({ required_error: 'Email is required' })
        .email('Invalid email address')
        .transform(normalizeEmail),
      purpose: z.enum(['signup', 'login'], {
        required_error: 'Purpose must be either "signup" or "login"',
      }),
      name: z.string().trim().optional(),
    })
    .refine(
      (data) => {
        if (data.purpose === 'signup') {
          return !!data.name && data.name.trim().length > 0;
        }
        return true;
      },
      {
        message: 'Name is required when purpose is signup',
        path: ['name'],
      },
    ),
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
    purpose: z.enum(['signup', 'login'], {
      required_error: 'Purpose must be either "signup" or "login"',
    }),
  }),
});

export const resendOtpSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'Email is required' })
      .email('Invalid email address')
      .transform(normalizeEmail),
    purpose: z.enum(['signup', 'login'], {
      required_error: 'Purpose must be either "signup" or "login"',
    }),
  }),
});

export type SendOtpInput = z.infer<typeof sendOtpSchema>['body'];
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>['body'];
export type ResendOtpInput = z.infer<typeof resendOtpSchema>['body'];
