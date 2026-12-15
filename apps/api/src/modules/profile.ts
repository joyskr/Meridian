import { z } from 'zod';
import { AppError } from '../platform/http/shared-error.js';
import type { MembershipService } from './memberships/membership-service.js';
import type { OrganizationActor } from './memberships/membership-types.js';

export type Profile = Record<string, string | null>;
const text = z.string().trim().min(1).max(200).nullable().optional();
const notes = z.string().trim().min(1).max(2000).nullable().optional();
const logo_url = z
  .url({ protocol: /^https?:$/ })
  .max(2048)
  .nullable()
  .optional();
const partner = {
  account_manager_id: text,
  payment_terms: z
    .enum([
      'Prepaid',
      'Due on receipt',
      'Net 15',
      'Net 30',
      'Net 45',
      'Net 60',
      'Net 90',
    ])
    .nullable()
    .optional(),
  tags: text,
};
export const advertiserProfile = z
  .strictObject({
    ...partner,
    legal_name: text,
    country: text,
    phone: text,
    tax_id: text,
    billing_address: notes,
    logo_url,
    reference_id: text,
  })
  .optional();
export const publisherProfile = z
  .strictObject({
    ...partner,
    traffic_sources: text,
    vertical: text,
    payment_method: text,
    minimum_payout: z
      .string()
      .regex(/^\d{1,10}(\.\d{1,2})?$/)
      .nullable()
      .optional(),
    telegram: text,
    skype: text,
    whatsapp: text,
    business_type: z.enum(['Individual', 'Company']).nullable().optional(),
    kyc_status: z
      .enum(['Pending', 'Verified', 'Rejected', 'Expired'])
      .nullable()
      .optional(),
  })
  .optional();
export const offerProfile = z
  .strictObject({
    tags: text,
    logo_url,
    allowed_countries: notes,
    devices: text,
    operating_systems: text,
    allowed_sources: notes,
    restricted_sources: notes,
    attribution_days: z
      .string()
      .regex(/^[1-9]\d{0,3}$/)
      .nullable()
      .optional(),
    visibility: z
      .enum(['Public', 'Private', 'Approval required'])
      .nullable()
      .optional(),
    incentivized: z.enum(['Allowed', 'Prohibited']).nullable().optional(),
    test_offer: z.enum(['Yes', 'No']).nullable().optional(),
    internal_notes: notes,
  })
  .optional();

const privileged = [
  'tax_id',
  'billing_address',
  'kyc_status',
  'account_manager_id',
  'internal_notes',
];
function admin(actor: OrganizationActor) {
  return ['owner', 'admin'].includes(actor.membership.role);
}
export function visibleProfile(actor: OrganizationActor, profile: Profile) {
  if (admin(actor)) return profile;
  return Object.fromEntries(
    Object.entries(profile).filter(([key]) => !privileged.includes(key))
  );
}

export async function validateProfile(
  actor: OrganizationActor,
  service: MembershipService,
  profile?: Profile
) {
  if (!profile) return;
  if (!admin(actor) && privileged.some((key) => Object.hasOwn(profile, key))) {
    throw new AppError(
      'profile_forbidden',
      'authorization',
      'Only owners and admins can edit private profile fields',
      403
    );
  }
  if (profile.account_manager_id) {
    const { membership } = await service.getMembership(
      actor,
      profile.account_manager_id
    );
    if (
      membership.status !== 'active' ||
      !['owner', 'admin', 'manager'].includes(membership.role)
    ) {
      throw new AppError(
        'invalid_account_manager',
        'validation',
        'Choose an active owner, admin or manager',
        400
      );
    }
  }
}

export function checkImportOrganization(
  actor: OrganizationActor,
  body: unknown
) {
  if (
    body &&
    typeof body === 'object' &&
    'expected_organization_id' in body &&
    body.expected_organization_id !== actor.organizationId
  ) {
    throw new AppError(
      'organization_changed',
      'conflict',
      'Organization changed. Reload the directory before importing.',
      409
    );
  }
}
