import { z } from 'zod';

const auditDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const positiveIntegerSchema = z.coerce.number().int().min(1);
const pageSizeSchema = z.coerce.number().int().min(1).max(100);
const optionalFilterSchema = z
  .string()
  .trim()
  .min(1)
  .optional();

export const auditLogsQuerySchema = z
  .object({
    action: optionalFilterSchema,
    entity_type: optionalFilterSchema,
    actor_user_id: optionalFilterSchema,
    actor_membership_id: optionalFilterSchema,
    start_date: auditDateSchema.optional(),
    end_date: auditDateSchema.optional(),
    sort_by: z.enum(['created_at', 'action', 'entity_type', 'entity_id']).default('created_at'),
    sort_direction: z.enum(['asc', 'desc']).default('desc'),
    page: positiveIntegerSchema.default(1),
    page_size: pageSizeSchema.default(25)
  })
  .superRefine((value, context) => {
    if (value.start_date && value.end_date && value.start_date > value.end_date) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'start_date must be less than or equal to end_date',
        path: ['start_date']
      });
    }
  });

