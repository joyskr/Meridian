import { z } from 'zod';

const isoTimestampSchema = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid ISO timestamp');

const nullableIsoTimestampSchema = z.union([isoTimestampSchema, z.null()]).optional();

export const updateBillingSubscriptionBodySchema = z
  .object({
    plan_id: z.string().trim().min(1).optional(),
    status: z.enum(['trialing', 'active', 'suspended', 'cancelled', 'expired']).optional(),
    trial_starts_at: nullableIsoTimestampSchema,
    trial_ends_at: nullableIsoTimestampSchema,
    current_period_starts_at: nullableIsoTimestampSchema,
    current_period_ends_at: nullableIsoTimestampSchema,
    suspended_at: nullableIsoTimestampSchema,
    cancelled_at: nullableIsoTimestampSchema,
    expired_at: nullableIsoTimestampSchema
  })
  .refine(
    (value) =>
      Object.values(value).some((fieldValue) => fieldValue !== undefined),
    {
      message: 'At least one subscription field must be provided'
    }
  );
