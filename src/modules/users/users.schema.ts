import { z } from 'zod';
import { normalizeEmail } from '../../utils/hash';

const userRoleSchema = z.enum(['admin', 'user']);

export const listUsersSchema = z.object({
  query: z.object({
    search: z.string().trim().optional(),
    role: userRoleSchema.optional(),
    isVerified: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true')
      .optional(),
  }),
});

export const userIdParamSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'User ID is required'),
  }),
});

export const createUserSchema = z.object({
  body: z.object({
    name: z.string({ required_error: 'Name is required' }).trim().min(1, 'Name is required'),
    email: z
      .string({ required_error: 'Email is required' })
      .email('Invalid email address')
      .transform(normalizeEmail),
    phone: z.string().trim().optional(),
    role: userRoleSchema.default('user'),
    isVerified: z.boolean().default(false),
  }),
});

export const updateUserSchema = z.object({
  params: z.object({
    id: z.string().trim().min(1, 'User ID is required'),
  }),
  body: z
    .object({
      name: z.string().trim().min(1, 'Name cannot be empty').optional(),
      email: z.string().email('Invalid email address').transform(normalizeEmail).optional(),
      phone: z.string().trim().optional(),
      role: userRoleSchema.optional(),
      isVerified: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
});

export type ListUsersQuery = z.infer<typeof listUsersSchema>['query'];
export type CreateUserInput = z.infer<typeof createUserSchema>['body'];
export type UpdateUserInput = z.infer<typeof updateUserSchema>['body'];
