import { z } from 'zod';

const positiveIntegerSchema = z.coerce.number().int().min(1);
const boundedPageSizeSchema = z.coerce.number().int().min(1).max(25);
const optionalQuerySchema = z.string().trim().min(1).max(120).optional();

export const internalSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(120),
  entity_type: z
    .enum([
      'all',
      'organization',
      'user',
      'membership',
      'publisher',
      'advertiser',
      'offer',
      'offer_assignment',
      'click',
      'conversion',
      'payout',
      'payout_batch',
      'payout_adjustment',
      'subscription'
    ])
    .default('all'),
  sort_by: z.enum(['display_label', 'entity_type', 'public_id']).default('display_label'),
  sort_direction: z.enum(['asc', 'desc']).default('asc'),
  page: positiveIntegerSchema.default(1),
  page_size: boundedPageSizeSchema.default(10)
});

export const internalOrganizationsQuerySchema = z.object({
  q: optionalQuerySchema,
  sort_by: z.enum(['name', 'created_at']).default('name'),
  sort_direction: z.enum(['asc', 'desc']).default('asc'),
  page: positiveIntegerSchema.default(1),
  page_size: boundedPageSizeSchema.default(10)
});

export const internalUsersQuerySchema = z.object({
  q: optionalQuerySchema,
  sort_by: z.enum(['email', 'created_at']).default('email'),
  sort_direction: z.enum(['asc', 'desc']).default('asc'),
  page: positiveIntegerSchema.default(1),
  page_size: boundedPageSizeSchema.default(10)
});
