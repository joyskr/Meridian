import { z } from 'zod';

export const listPayoutBatchesQuerySchema = z.object({
  status: z.enum(['draft', 'approved', 'exported', 'reconciled', 'all']).default('all')
});

export const listPayoutsQuerySchema = z.object({
  batch_id: z.string().trim().min(1).optional()
});

export const listPayoutAdjustmentsQuerySchema = z.object({
  payout_id: z.string().trim().min(1).optional(),
  batch_id: z.string().trim().min(1).optional()
});

export const createPayoutAdjustmentBodySchema = z.object({
  payout_id: z.string().trim().min(1),
  adjustment_type: z.enum(['positive', 'negative']),
  adjustment_amount: z.string().trim().regex(/^\d+(\.\d{1,2})?$/),
  reason: z.string().trim().min(1)
});
