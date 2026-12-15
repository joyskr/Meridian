import { advertiserProfile } from '../profile.js';
import { z } from 'zod';

const optionalTrimmedString = z.string().trim().max(160).transform(emptyToNull).nullable().optional();
const optionalNotes = z.string().trim().max(4000).transform(emptyToNull).nullable().optional();
const optionalEmail = z.email().transform((value) => value.trim().toLowerCase()).nullable().optional();
const optionalUrl = z.url().max(500).transform((value) => value.trim()).nullable().optional();

export const createAdvertiserSchema = z.object({
  name: z.string().trim().min(1).max(160),
  website_url: optionalUrl,
  primary_contact_name: optionalTrimmedString,
  primary_contact_email: optionalEmail,
  profile: advertiserProfile,
  billing_contact: optionalTrimmedString,
  billing_email: optionalEmail,
  monthly_budget: z.string().trim().regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Enter a USD amount with up to two decimals').nullable().optional(),
  notes: optionalNotes
});

export const updateAdvertiserSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  website_url: optionalUrl,
  primary_contact_name: optionalTrimmedString,
  primary_contact_email: optionalEmail,
  profile: advertiserProfile,
  billing_contact: optionalTrimmedString,
  billing_email: optionalEmail,
  monthly_budget: z.string().trim().regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Enter a USD amount with up to two decimals').nullable().optional(),
  notes: optionalNotes
}).refine(
  (value) =>
    value.name !== undefined ||
    value.website_url !== undefined ||
    value.primary_contact_name !== undefined ||
    value.primary_contact_email !== undefined ||
    value.profile !== undefined ||
    value.billing_contact !== undefined ||
    value.billing_email !== undefined ||
    value.monthly_budget !== undefined ||
    value.notes !== undefined,
  {
    message: 'At least one field must be provided'
  }
);

export const listAdvertisersQuerySchema = z.object({
  status: z.enum(['active', 'archived', 'all']).default('active')
});

function emptyToNull(value: string) {
  return value.length === 0 ? null : value;
}
