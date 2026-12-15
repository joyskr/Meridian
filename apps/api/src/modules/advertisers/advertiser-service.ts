import {generateSecret,digest} from '../tracking/postbacks.js';
import { visibleProfile, type Profile } from '../profile.js';
import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { AdvertiserRepository } from './advertiser-repository.js';
import type { AdvertiserRecord } from './advertiser-types.js';

export class AdvertiserService {
  constructor(private readonly repository: AdvertiserRepository) {}

  async listAdvertisers(actor: OrganizationActor, status: 'active' | 'archived' | 'all') {
    const advertisers = await this.repository.listAdvertisers(actor.organizationId, status);

    return {
      advertisers: advertisers.map(row => presentAdvertiser(actor, row))
    };
  }

  async getAdvertiser(actor: OrganizationActor, advertiserId: string) {
    const advertiser = await this.requireAdvertiser(actor.organizationId, advertiserId);

    return {
      advertiser: presentAdvertiser(actor, advertiser)
    };
  }

  async createAdvertiser(
    actor: OrganizationActor,
    input: {
      name: string;
      websiteUrl: string | null;
      primaryContactName: string | null;
      primaryContactEmail: string | null;
      profile?: Profile;
      billing_contact: string | null;
      billing_email: string | null;
      monthly_budget: string | null;
      notes: string | null;
    }
  ) {
    ensureAdvertiserWriteAllowed(actor);

    const name = normalizeName(input.name);
    await this.ensureActiveNameAvailable(actor.organizationId, name);

    const secret=generateSecret();
    const advertiser = await this.repository.withTransaction(async (repository) => {
      const createdAdvertiser = await repository.createAdvertiser({
        id: createPublicId('adv'),
        organizationId: actor.organizationId,
        name,
        normalizedName: normalizeAdvertiserName(name),
        websiteUrl: normalizeNullable(input.websiteUrl),
        primaryContactName: normalizeNullable(input.primaryContactName),
        primaryContactEmail: normalizeEmail(input.primaryContactEmail),
        profile: input.profile ?? {},
        billing_contact: input.billing_contact,
        billing_email: input.billing_email,
        monthly_budget: input.monthly_budget,
        notes: normalizeNullable(input.notes)
      });

      await repository.provision(createdAdvertiser.id,digest(secret));
      await repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'advertiser_create',
        entityType: 'advertiser',
        entityId: createdAdvertiser.id,
        details: JSON.stringify({
          before: null,
          after: buildAdvertiserAuditState(createdAdvertiser),
          metadata: {
            status_change: 'created'
          }
        })
      });

      return createdAdvertiser;
    });

    return {
      postback_key: ["owner","admin"].includes(actor.membership.role)?secret:undefined, advertiser: presentAdvertiser(actor, advertiser)
    };
  }

  async updateAdvertiser(
    actor: OrganizationActor,
    advertiserId: string,
    input: {
      name?: string;
      websiteUrl?: string | null;
      primaryContactName?: string | null;
      primaryContactEmail?: string | null;
      profile?: Profile;
      billing_contact?: string | null;
      billing_email?: string | null;
      monthly_budget?: string | null;
      notes?: string | null;
    }
  ) {
    ensureAdvertiserWriteAllowed(actor);

    const advertiser = await this.requireAdvertiser(actor.organizationId, advertiserId);

    if (advertiser.status === 'archived') {
      throw new AppError(
        'advertiser_archived',
        'business_rule',
        'Archived advertisers must be restored before they can be updated',
        422
      );
    }

    const nextName = input.name !== undefined ? normalizeName(input.name) : advertiser.name;
    await this.ensureActiveNameAvailable(actor.organizationId, nextName, advertiser.id);

    const updatedAdvertiser = await this.repository.withTransaction(async (repository) => {
      const nextState = {
        id: advertiser.id,
        name: nextName,
        normalizedName: normalizeAdvertiserName(nextName),
        websiteUrl:
          input.websiteUrl !== undefined ? normalizeNullable(input.websiteUrl) : advertiser.website_url,
        primaryContactName:
          input.primaryContactName !== undefined
            ? normalizeNullable(input.primaryContactName)
            : advertiser.primary_contact_name,
        primaryContactEmail:
          input.primaryContactEmail !== undefined
            ? normalizeEmail(input.primaryContactEmail)
            : advertiser.primary_contact_email,
        profile: { ...advertiser.profile, ...input.profile },
        billing_contact: input.billing_contact !== undefined ? input.billing_contact : advertiser.billing_contact,
        billing_email: input.billing_email !== undefined ? input.billing_email : advertiser.billing_email,
        monthly_budget: input.monthly_budget !== undefined ? input.monthly_budget : advertiser.monthly_budget,
        notes: input.notes !== undefined ? normalizeNullable(input.notes) : advertiser.notes
      };

      const updated = await repository.updateAdvertiser(nextState);

      if (!updated) {
        return null;
      }

      await repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'advertiser_update',
        entityType: 'advertiser',
        entityId: updated.id,
        details: JSON.stringify({
          before: buildAdvertiserAuditState(advertiser),
          after: buildAdvertiserAuditState(updated)
        })
      });

      return updated;
    });

    if (!updatedAdvertiser) {
      throw new AppError('advertiser_not_found', 'not_found', 'Advertiser not found', 404);
    }

    return {
      advertiser: presentAdvertiser(actor, updatedAdvertiser)
    };
  }

  async archiveAdvertiser(actor: OrganizationActor, advertiserId: string) {
    ensureAdvertiserWriteAllowed(actor);

    const advertiser = await this.requireAdvertiser(actor.organizationId, advertiserId);

    if (advertiser.status === 'archived') {
      return {
        advertiser: presentAdvertiser(actor, advertiser)
      };
    }

    const archivedAdvertiser = await this.repository.withTransaction(async (repository) => {
      const updated = await repository.updateAdvertiserStatus(advertiser.id, 'archived', new Date());

      if (!updated) {
        return null;
      }

      await repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'advertiser_archive',
        entityType: 'advertiser',
        entityId: updated.id,
        details: JSON.stringify({
          before: buildAdvertiserAuditState(advertiser),
          after: buildAdvertiserAuditState(updated),
          metadata: {
            previous_status: advertiser.status,
            next_status: updated.status
          }
        })
      });

      return updated;
    });

    if (!archivedAdvertiser) {
      throw new AppError('advertiser_not_found', 'not_found', 'Advertiser not found', 404);
    }

    return {
      advertiser: presentAdvertiser(actor, archivedAdvertiser)
    };
  }

  async restoreAdvertiser(actor: OrganizationActor, advertiserId: string) {
    ensureAdvertiserWriteAllowed(actor);

    const advertiser = await this.requireAdvertiser(actor.organizationId, advertiserId);

    if (advertiser.status === 'active') {
      return {
        advertiser: presentAdvertiser(actor, advertiser)
      };
    }

    await this.ensureActiveNameAvailable(actor.organizationId, advertiser.name, advertiser.id);

    const restoredAdvertiser = await this.repository.withTransaction(async (repository) => {
      const updated = await repository.updateAdvertiserStatus(advertiser.id, 'active', null);

      if (!updated) {
        return null;
      }

      await repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'advertiser_restore',
        entityType: 'advertiser',
        entityId: updated.id,
        details: JSON.stringify({
          before: buildAdvertiserAuditState(advertiser),
          after: buildAdvertiserAuditState(updated),
          metadata: {
            previous_status: advertiser.status,
            next_status: updated.status
          }
        })
      });

      return updated;
    });

    if (!restoredAdvertiser) {
      throw new AppError('advertiser_not_found', 'not_found', 'Advertiser not found', 404);
    }

    return {
      advertiser: presentAdvertiser(actor, restoredAdvertiser)
    };
  }

  private async requireAdvertiser(organizationId: string, advertiserId: string) {
    const advertiser = await this.repository.findAdvertiser(organizationId, advertiserId);

    if (!advertiser) {
      throw new AppError('advertiser_not_found', 'not_found', 'Advertiser not found', 404);
    }

    return advertiser;
  }

  private async ensureActiveNameAvailable(
    organizationId: string,
    name: string,
    excludedAdvertiserId: string | null = null
  ) {
    const duplicate = await this.repository.findActiveDuplicateByNormalizedName(
      organizationId,
      normalizeAdvertiserName(name),
      excludedAdvertiserId
    );

    if (duplicate) {
      throw new AppError(
        'advertiser_duplicate_name',
        'conflict',
        'An active advertiser with this name already exists',
        409
      );
    }
  }
}

function ensureAdvertiserWriteAllowed(actor: OrganizationActor) {
  if (actor.membership.role === 'owner' || actor.membership.role === 'admin' || actor.membership.role === 'manager') {
    return;
  }

  throw new AppError(
    'advertiser_write_forbidden',
    'authorization',
    'Current membership cannot modify advertisers',
    403
  );
}

function presentAdvertiser(actor: OrganizationActor, advertiser: AdvertiserRecord) {
  return {
    id: advertiser.id,
    name: advertiser.name,
    website_url: advertiser.website_url,
    primary_contact_name: advertiser.primary_contact_name,
    primary_contact_email: advertiser.primary_contact_email,
    profile: visibleProfile(actor, advertiser.profile),
    billing_contact: advertiser.billing_contact,
    billing_email: advertiser.billing_email,
    monthly_budget: advertiser.monthly_budget == null ? null : Number(advertiser.monthly_budget).toFixed(2),
    notes: advertiser.notes,
    status: advertiser.status,
    archived_at: advertiser.archived_at ? advertiser.archived_at.toISOString() : null,
    created_at: advertiser.created_at.toISOString(),
    updated_at: advertiser.updated_at.toISOString()
  };
}

function buildAdvertiserAuditState(advertiser: AdvertiserRecord) {
  return {
    name: advertiser.name,
    website_url: advertiser.website_url,
    primary_contact_name: advertiser.primary_contact_name,
    primary_contact_email: advertiser.primary_contact_email,
    profile: advertiser.profile,
    billing_contact: advertiser.billing_contact,
    billing_email: advertiser.billing_email,
    monthly_budget: advertiser.monthly_budget == null ? null : Number(advertiser.monthly_budget).toFixed(2),
    notes: advertiser.notes,
    status: advertiser.status,
    archived_at: advertiser.archived_at ? advertiser.archived_at.toISOString() : null
  };
}

function normalizeName(value: string) {
  return value.trim();
}

function normalizeAdvertiserName(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeNullable(value: string | null | undefined) {
  if (value == null) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function normalizeEmail(value: string | null | undefined) {
  if (value == null) {
    return null;
  }

  const trimmed = value.trim().toLowerCase();
  return trimmed.length === 0 ? null : trimmed;
}
