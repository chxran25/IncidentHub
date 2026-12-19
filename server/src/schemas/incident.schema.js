import { z } from 'zod';
import { objectId } from './common.schema.js';
import { STATUSES, SEVERITIES } from '../utils/incidentStatus.js';

export const createIncidentSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().max(5000).optional(),
  severity: z.enum(SEVERITIES),
  service: objectId,
  assignee: objectId.nullable().optional(),
});

// strictObject: unknown keys are an ERROR here, not silently dropped. So
// sending { status: 'resolved' } to PATCH fails loudly with 400 instead of
// "succeeding" while doing nothing. Status changes must go through /status.
export const updateIncidentSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(5000).optional(),
    severity: z.enum(SEVERITIES).optional(),
    assignee: objectId.nullable().optional(), // null = unassign
  })
  .refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update');

export const changeStatusSchema = z.object({
  status: z.enum(STATUSES),
  message: z.string().trim().max(2000).optional(),
});

export const addNoteSchema = z.object({
  message: z.string().trim().min(1, 'Note cannot be empty').max(2000),
});

// Query strings are always strings, so numbers are coerced.
export const listIncidentsQuerySchema = z.object({
  status: z.enum(STATUSES).optional(),
  severity: z.enum(SEVERITIES).optional(),
  service: objectId.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  // "severity" sorts SEV1 first (string order happens to match criticality).
  sort: z.enum(['-createdAt', 'createdAt', 'severity', '-severity']).default('-createdAt'),
});
