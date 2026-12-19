import { z } from 'zod';

const name = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes (e.g. payments-api)')
  .max(60);

export const createServiceSchema = z.object({
  name,
  description: z.string().trim().max(500).optional(),
  ownerTeam: z.string().trim().max(60).optional(),
});

export const updateServiceSchema = z
  .strictObject({
    name: name.optional(),
    description: z.string().trim().max(500).optional(),
    ownerTeam: z.string().trim().max(60).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update');
