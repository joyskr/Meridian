import { z } from 'zod';
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(v + 'T00:00:00Z');
    return (
      !v.startsWith('0000') &&
      !isNaN(d.getTime()) &&
      d.toISOString().slice(0, 10) === v
    );
  }, 'Use a real UTC date');
export const reviewQuery = z
  .object({
    state: z
      .enum(['watch', 'pending', 'released', 'excluded', 'clicks'])
      .default('pending'),
    offset: z.coerce.number().int().min(0).max(2147483647).default(0),
    publisher_id: z.string().min(1).max(160).optional(),
    offer_id: z.string().min(1).max(160).optional(),
    signal: z
      .enum([
        'automated_client',
        'before_click',
        'high_conversion_rate',
        'repeated_click_conversion',
        'ip_burst',
        'fast_conversion',
        'late_conversion',
        'blocked_ip',
        'blocked_source',
      ])
      .optional(),
    min_score: z.coerce.number().int().min(0).max(100).optional(),
    q: z.string().trim().max(160).optional(),
    from: date.optional(),
    to: date.optional(),
    format: z.enum(['json', 'csv']).default('json'),
  })
  .refine(
    (q) => !q.from || !q.to || q.from <= q.to,
    'Start date must be on or before end date'
  )
  .refine(
    (q) => q.state !== 'clicks' || q.min_score === undefined,
    'Risk score filtering applies to conversion reviews'
  );
export type ReviewFilters = Partial<z.infer<typeof reviewQuery>>;
export const bulkReviewBody = z
  .object({
    conversion_ids: z.array(z.string().min(1).max(160)).min(1).max(100),
    state: z.enum(['released', 'excluded']),
    note: z.string().trim().min(1).max(500),
  })
  .strict()
  .refine(
    (v) => new Set(v.conversion_ids).size === v.conversion_ids.length,
    'Each conversion may appear once'
  );
