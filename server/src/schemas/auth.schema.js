import { z } from 'zod';

// Note: there is no `role` field. If register accepted a role, anyone could
// sign themselves up as admin. New users are responders; admins are created
// by the seed script (or by another admin, later).
export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  email: z.email('Invalid email').trim().toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72), // bcrypt ignores bytes past 72
});

export const loginSchema = z.object({
  email: z.email('Invalid email').trim().toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});
