import { type Profile } from '../profile.js';
import type { Database, Queryable } from '../../platform/database/database.js';
import type { AdvertiserRecord, AdvertiserStatus } from './advertiser-types.js';

export class AdvertiserRepository {
  constructor(private readonly database: Database) {}

  async withTransaction<Result>(callback: (repository: AdvertiserRepository) => Promise<Result>) {
    return this.database.withTransaction((client) =>
      callback(new AdvertiserRepository(transactionalDatabase(client)))
    );
  }

  async provision(id:string,hash:string){
 await this.database.query('INSERT INTO advertiser_integrations(advertiser_id,credential) VALUES ($1,$2)',[id,hash])
 }
 async createAdvertiser(advertiser: {
    id: string;
    organizationId: string;
    name: string;
    normalizedName: string;
    websiteUrl: string | null;
    primaryContactName: string | null;
    primaryContactEmail: string | null;
    profile: Profile;
    billing_contact: string | null;
    billing_email: string | null;
    monthly_budget: string | null;
    notes: string | null;
  }) {
    const result = await this.database.query<AdvertiserRecord>(
      `INSERT INTO advertisers (
         id,
         organization_id,
         name,
         normalized_name,
         website_url,
         primary_contact_name,
         primary_contact_email,
         notes,
         billing_contact,
         billing_email,
         monthly_budget,
         profile,
         status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'active')
       RETURNING id, organization_id, name, normalized_name, website_url, primary_contact_name,
         primary_contact_email, notes, billing_contact, billing_email, monthly_budget, profile, status, archived_at, created_at, updated_at`,
      [
        advertiser.id,
        advertiser.organizationId,
        advertiser.name,
        advertiser.normalizedName,
        advertiser.websiteUrl,
        advertiser.primaryContactName,
        advertiser.primaryContactEmail,
        advertiser.notes,
        advertiser.billing_contact,
        advertiser.billing_email,
        advertiser.monthly_budget,
        JSON.stringify(advertiser.profile)
      ]
    );

    return result.rows[0];
  }

  async listAdvertisers(organizationId: string, status: 'active' | 'archived' | 'all') {
    const values: unknown[] = [organizationId];
    let statusFilter = '';

    if (status !== 'all') {
      values.push(status);
      statusFilter = 'AND status = $2';
    }

    const result = await this.database.query<AdvertiserRecord>(
      `SELECT id, organization_id, name, normalized_name, website_url, primary_contact_name,
          primary_contact_email, notes, billing_contact, billing_email, monthly_budget, profile, status, archived_at, created_at, updated_at
       FROM advertisers
       WHERE organization_id = $1
         ${statusFilter}
       ORDER BY created_at DESC, id DESC`,
      values
    );

    return result.rows;
  }

  async findAdvertiser(organizationId: string, advertiserId: string) {
    const result = await this.database.query<AdvertiserRecord>(
      `SELECT id, organization_id, name, normalized_name, website_url, primary_contact_name,
          primary_contact_email, notes, billing_contact, billing_email, monthly_budget, profile, status, archived_at, created_at, updated_at
       FROM advertisers
       WHERE organization_id = $1
         AND id = $2
       LIMIT 1`,
      [organizationId, advertiserId]
    );

    return result.rows[0] ?? null;
  }

  async findActiveDuplicateByNormalizedName(
    organizationId: string,
    normalizedName: string,
    excludedAdvertiserId: string | null = null
  ) {
    const values: unknown[] = [organizationId, normalizedName];
    let exclusionClause = '';

    if (excludedAdvertiserId) {
      values.push(excludedAdvertiserId);
      exclusionClause = 'AND id <> $3';
    }

    const result = await this.database.query<AdvertiserRecord>(
      `SELECT id, organization_id, name, normalized_name, website_url, primary_contact_name,
          primary_contact_email, notes, billing_contact, billing_email, monthly_budget, profile, status, archived_at, created_at, updated_at
       FROM advertisers
       WHERE organization_id = $1
         AND normalized_name = $2
         AND status = 'active'
         ${exclusionClause}
       LIMIT 1`,
      values
    );

    return result.rows[0] ?? null;
  }

  async updateAdvertiser(advertiser: {
    id: string;
    name: string;
    normalizedName: string;
    websiteUrl: string | null;
    primaryContactName: string | null;
    primaryContactEmail: string | null;
    profile: Profile;
    billing_contact: string | null;
    billing_email: string | null;
    monthly_budget: string | null;
    notes: string | null;
  }) {
    const result = await this.database.query<AdvertiserRecord>(
      `UPDATE advertisers
       SET name = $2,
           normalized_name = $3,
           website_url = $4,
           primary_contact_name = $5,
           primary_contact_email = $6,
           notes = $7,
           billing_contact = $8,
           billing_email = $9,
           monthly_budget = $10,
           profile = $11,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, organization_id, name, normalized_name, website_url, primary_contact_name,
         primary_contact_email, notes, billing_contact, billing_email, monthly_budget, profile, status, archived_at, created_at, updated_at`,
      [
        advertiser.id,
        advertiser.name,
        advertiser.normalizedName,
        advertiser.websiteUrl,
        advertiser.primaryContactName,
        advertiser.primaryContactEmail,
        advertiser.notes,
        advertiser.billing_contact,
        advertiser.billing_email,
        advertiser.monthly_budget,
        JSON.stringify(advertiser.profile)
      ]
    );

    return result.rows[0] ?? null;
  }

  async updateAdvertiserStatus(advertiserId: string, status: AdvertiserStatus, archivedAt: Date | null) {
    const result = await this.database.query<AdvertiserRecord>(
      `UPDATE advertisers
       SET status = $2,
           archived_at = $3,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, organization_id, name, normalized_name, website_url, primary_contact_name,
         primary_contact_email, notes, billing_contact, billing_email, monthly_budget, profile, status, archived_at, created_at, updated_at`,
      [advertiserId, status, archivedAt]
    );

    return result.rows[0] ?? null;
  }

  async createAuditLog(log: {
    id: string;
    organizationId: string;
    actorUserId: string;
    actorMembershipId: string;
    action: string;
    entityType: string;
    entityId: string;
    details: string;
  }) {
    await this.database.query(
      `INSERT INTO audit_logs (
         id,
         organization_id,
         actor_user_id,
         actor_membership_id,
         action,
         entity_type,
         entity_id,
         details
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        log.id,
        log.organizationId,
        log.actorUserId,
        log.actorMembershipId,
        log.action,
        log.entityType,
        log.entityId,
        log.details
      ]
    );
  }
}

function transactionalDatabase(client: Queryable): Database {
  return {
    query(queryText, values) {
      return client.query(queryText, values);
    },
    withTransaction() {
      throw new Error('Nested transactions are not supported in advertiser repository');
    },
    async close() {}
  };
}
