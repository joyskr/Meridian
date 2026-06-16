import { z } from 'zod';

const reportDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const sortDirectionSchema = z.enum(['asc', 'desc']).default('asc');
const positiveIntegerSchema = z.coerce.number().int().min(1);
const reportPageSizeSchema = z.coerce.number().int().min(1).max(100);

export const trafficReportQuerySchema = buildReportQuerySchema({
  dimensionValues: ['none', 'publisher', 'advertiser', 'offer'] as const,
  sortByValues: ['bucket_start', 'dimension_name', 'click_count', 'unique_click_count'] as const
});

export const conversionReportQuerySchema = buildReportQuerySchema({
  dimensionValues: ['none', 'publisher', 'advertiser', 'offer', 'event_type'] as const,
  sortByValues: [
    'bucket_start',
    'dimension_name',
    'click_count',
    'received_conversion_count',
    'finalized_conversion_count',
    'rejected_conversion_count',
    'event_conversion_rate'
  ] as const
});

export const financialReportQuerySchema = buildReportQuerySchema({
  dimensionValues: ['none', 'publisher', 'advertiser', 'offer', 'event_type'] as const,
  sortByValues: [
    'bucket_start',
    'dimension_name',
    'click_count',
    'advertiser_payout_total',
    'original_publisher_payout_total',
    'positive_adjustment_total',
    'negative_adjustment_total',
    'effective_publisher_payout_total',
    'earnings_per_click',
    'effective_earnings_per_click'
  ] as const
});

export const payoutBatchReportQuerySchema = buildReportQuerySchema({
  dimensionValues: ['none', 'batch'] as const,
  sortByValues: [
    'bucket_start',
    'batch_id',
    'batch_status',
    'approved_at',
    'exported_at',
    'reconciled_at',
    'approved_batch_count',
    'exported_batch_count',
    'reconciled_batch_count'
  ] as const
});

function buildReportQuerySchema<
  TDimension extends [string, ...string[]],
  TSortBy extends [string, ...string[]]
>(config: {
  dimensionValues: TDimension;
  sortByValues: TSortBy;
}) {
  return z
    .object({
      start_date: reportDateSchema.optional(),
      end_date: reportDateSchema.optional(),
      bucket: z.enum(['day', 'month']).default('day'),
      dimension: z.enum(config.dimensionValues).default(config.dimensionValues[0]),
      sort_by: z.enum(config.sortByValues).default(config.sortByValues[0]),
      sort_direction: sortDirectionSchema,
      page: positiveIntegerSchema.default(1),
      page_size: reportPageSizeSchema.default(25),
      format: z.enum(['json', 'csv']).default('json')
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
}
