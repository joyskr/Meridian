import type { QueryResultRow } from 'pg';
import type { Database } from '../../platform/database/database.js';
import type {
  InternalAdvertiserDetailRecord,
  InternalAuditRecord,
  InternalClickDetailRecord,
  InternalConversionDetailRecord,
  InternalMembershipDetailRecord,
  InternalOfferAssignmentDetailRecord,
  InternalOfferDetailRecord,
  InternalOfferEventDefinitionRecord,
  InternalOrganizationDetailRecord,
  InternalOrganizationListFilters,
  InternalOrganizationSummaryRecord,
  InternalPaginationResult,
  InternalPayoutAdjustmentDetailRecord,
  InternalPayoutBatchDetailRecord,
  InternalPayoutDetailRecord,
  InternalPublisherDetailRecord,
  InternalSearchFilters,
  InternalSearchResultRecord,
  InternalSubscriptionDetailRecord,
  InternalUserDetailRecord,
  InternalUserListFilters,
  InternalUserSummaryRecord
} from './internal-types.js';

export class InternalRepository {
  constructor(private readonly database: Database) {}

  async createPrivilegedAuditLog(input: {
    id: string;
    actorUserId: string | null;
    actorEmail: string | null;
    action: string;
    targetEntityType: string;
    targetEntityId: string;
    outcome: InternalAuditRecord['outcome'];
    resultCount: number | null;
    requestMetadata: string;
  }) {
    await this.database.query(
      `INSERT INTO internal_audit_logs (
         id,
         actor_user_id,
         actor_email,
         action,
         target_entity_type,
         target_entity_id,
         outcome,
         result_count,
         request_metadata
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        input.id,
        input.actorUserId,
        input.actorEmail,
        input.action,
        input.targetEntityType,
        input.targetEntityId,
        input.outcome,
        input.resultCount,
        input.requestMetadata
      ]
    );
  }

  async search(filters: InternalSearchFilters) {
    const baseValues: unknown[] = [likePattern(filters.q)];
    const whereClauses: string[] = [];

    if (filters.entityType !== 'all') {
      baseValues.push(filters.entityType);
      whereClauses.push(`entity_type = $${baseValues.length}`);
    }

    const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const query = searchUnionQuery('$1');
    const values = [...baseValues];
    const countQuery = `SELECT COUNT(*)::text AS total_rows FROM (${query}) search_rows ${whereClause}`;
    const paginationValues = [
      ...values,
      filters.pageSize,
      (filters.page - 1) * filters.pageSize
    ];
    const countResult = await this.database.query<{ total_rows: string }>(countQuery, values);
    const result = await this.database.query<InternalSearchResultRecord>(
      `SELECT entity_type,
          public_id,
          display_label,
          summary_text
       FROM (${query}) search_rows
       ${whereClause}
       ORDER BY ${searchSortColumn(filters.sortBy)} ${filters.sortDirection.toUpperCase()}, public_id ASC
       LIMIT $${values.length + 1}
       OFFSET $${values.length + 2}`,
      paginationValues
    );

    return {
      rows: result.rows,
      totalRows: Number(countResult.rows[0]?.total_rows ?? 0)
    };
  }

  async listOrganizations(filters: InternalOrganizationListFilters) {
    const values: unknown[] = [];
    const whereClauses: string[] = [];

    if (filters.q) {
      values.push(likePattern(filters.q));
      whereClauses.push(`(LOWER(name) LIKE $${values.length} OR LOWER(id) LIKE $${values.length})`);
    }

    return this.listWithCount<InternalOrganizationSummaryRecord>({
      fromClause: `FROM organizations`,
      whereClauses,
      values,
      orderBy: `${organizationSortColumn(filters.sortBy)} ${filters.sortDirection.toUpperCase()}, id ASC`,
      limit: filters.pageSize,
      offset: (filters.page - 1) * filters.pageSize,
      selectClause: `SELECT id, name, created_at, updated_at`
    });
  }

  async listUsers(filters: InternalUserListFilters) {
    const values: unknown[] = [];
    const whereClauses: string[] = [];

    if (filters.q) {
      values.push(likePattern(filters.q));
      whereClauses.push(`(LOWER(email) LIKE $${values.length} OR LOWER(id) LIKE $${values.length})`);
    }

    return this.listWithCount<InternalUserSummaryRecord>({
      fromClause: `FROM users`,
      whereClauses,
      values,
      orderBy: `${userSortColumn(filters.sortBy)} ${filters.sortDirection.toUpperCase()}, id ASC`,
      limit: filters.pageSize,
      offset: (filters.page - 1) * filters.pageSize,
      selectClause: `SELECT id, email, email_verified_at, created_at, updated_at`
    });
  }

  async findOrganizationById(organizationId: string) {
    return this.findOne<InternalOrganizationDetailRecord>(
      `SELECT id, name, created_at, updated_at
       FROM organizations
       WHERE id = $1
       LIMIT 1`,
      [organizationId]
    );
  }

  async findUserById(userId: string) {
    return this.findOne<InternalUserDetailRecord>(
      `SELECT id, email, email_verified_at, created_at, updated_at
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [userId]
    );
  }

  async findMembershipById(membershipId: string) {
    return this.findOne<InternalMembershipDetailRecord>(
      `SELECT memberships.id,
          memberships.organization_id,
          organizations.name AS organization_name,
          memberships.user_id,
          users.email AS user_email,
          memberships.role,
          memberships.status,
          memberships.manager_membership_id,
          memberships.created_at,
          memberships.updated_at
       FROM memberships
       JOIN organizations ON organizations.id = memberships.organization_id
       JOIN users ON users.id = memberships.user_id
       WHERE memberships.id = $1
       LIMIT 1`,
      [membershipId]
    );
  }

  async findPublisherById(publisherId: string) {
    return this.findOne<InternalPublisherDetailRecord>(
      `SELECT publishers.id,
          publishers.organization_id,
          organizations.name AS organization_name,
          publishers.name,
          publishers.website_url,
          publishers.primary_contact_name,
          publishers.primary_contact_email,
          publishers.publisher_tier,
          publishers.publisher_postback_percent,
          publishers.status,
          publishers.archived_at,
          publishers.created_at,
          publishers.updated_at
       FROM publishers
       JOIN organizations ON organizations.id = publishers.organization_id
       WHERE publishers.id = $1
       LIMIT 1`,
      [publisherId]
    );
  }

  async findAdvertiserById(advertiserId: string) {
    return this.findOne<InternalAdvertiserDetailRecord>(
      `SELECT advertisers.id,
          advertisers.organization_id,
          organizations.name AS organization_name,
          advertisers.name,
          advertisers.website_url,
          advertisers.primary_contact_name,
          advertisers.primary_contact_email,
          advertisers.status,
          advertisers.archived_at,
          advertisers.created_at,
          advertisers.updated_at
       FROM advertisers
       JOIN organizations ON organizations.id = advertisers.organization_id
       WHERE advertisers.id = $1
       LIMIT 1`,
      [advertiserId]
    );
  }

  async findOfferById(offerId: string) {
    return this.findOne<InternalOfferDetailRecord>(
      `SELECT offers.id,
          offers.organization_id,
          organizations.name AS organization_name,
          offers.advertiser_id,
          advertisers.name AS advertiser_name,
          offers.name,
          offers.description,
          offers.tracking_slug,
          offers.terms,
          offers.start_at,
          offers.end_at,
          offers.daily_cap,
          offers.monthly_cap,
          offers.overall_cap,
          offers.status,
          offers.archived_at,
          offers.created_at,
          offers.updated_at
       FROM offers
       JOIN organizations ON organizations.id = offers.organization_id
       JOIN advertisers ON advertisers.id = offers.advertiser_id
       WHERE offers.id = $1
       LIMIT 1`,
      [offerId]
    );
  }

  async listOfferEventDefinitions(offerId: string) {
    const result = await this.database.query<InternalOfferEventDefinitionRecord>(
      `SELECT id,
          event_code,
          event_name,
          advertiser_payout::text AS advertiser_payout
       FROM offer_event_definitions
       WHERE offer_id = $1
       ORDER BY event_code ASC, id ASC`,
      [offerId]
    );

    return result.rows;
  }

  async findOfferAssignmentById(assignmentId: string) {
    return this.findOne<InternalOfferAssignmentDetailRecord>(
      `SELECT offer_assignments.id,
          offer_assignments.organization_id,
          organizations.name AS organization_name,
          offer_assignments.offer_id,
          offers.name AS offer_name,
          offer_assignments.publisher_id,
          publishers.name AS publisher_name,
          offer_assignments.conversion_visibility_percent,
          offer_assignments.postback_percent,
          offer_assignments.status,
          offer_assignments.archived_at,
          offer_assignments.redirect_url,
          offer_assignments.created_at,
          offer_assignments.updated_at
       FROM offer_assignments
       JOIN organizations ON organizations.id = offer_assignments.organization_id
       JOIN offers ON offers.id = offer_assignments.offer_id
       JOIN publishers ON publishers.id = offer_assignments.publisher_id
       WHERE offer_assignments.id = $1
       LIMIT 1`,
      [assignmentId]
    );
  }

  async findClickById(clickId: string) {
    return this.findOne<InternalClickDetailRecord>(
      `SELECT clicks.id,
          clicks.organization_id,
          organizations.name AS organization_name,
          clicks.offer_assignment_id,
          clicks.offer_id,
          offers.name AS offer_name,
          clicks.publisher_id,
          publishers.name AS publisher_name,
          clicks.advertiser_id,
          advertisers.name AS advertiser_name,
          clicks.tracking_resolution_status,
          clicks.resolved_redirect_url,
          clicks.request_ip_hash,
          clicks.attribution_sub1,
          clicks.attribution_sub2,
          clicks.attribution_sub3,
          clicks.attribution_sub4,
          clicks.attribution_sub5,
          clicks.attribution_utm_source,
          clicks.attribution_utm_medium,
          clicks.attribution_utm_campaign,
          clicks.attribution_utm_content,
          clicks.attribution_utm_term,
          clicks.request_user_agent,
          clicks.request_referer,
          clicks.request_id,
          clicks.clicked_at,
          clicks.created_at
       FROM clicks
       JOIN organizations ON organizations.id = clicks.organization_id
       JOIN offers ON offers.id = clicks.offer_id
       JOIN publishers ON publishers.id = clicks.publisher_id
       JOIN advertisers ON advertisers.id = clicks.advertiser_id
       WHERE clicks.id = $1
       LIMIT 1`,
      [clickId]
    );
  }

  async findConversionById(conversionId: string) {
    return this.findOne<InternalConversionDetailRecord>(
      `SELECT conversions.id,
          conversions.organization_id,
          organizations.name AS organization_name,
          conversions.advertiser_id,
          advertisers.name AS advertiser_name,
          conversions.offer_assignment_id,
          conversions.click_id,
          conversions.offer_id,
          offer_entities.name AS offer_name,
          conversions.publisher_id,
          publishers.name AS publisher_name,
          conversions.source_surface,
          conversions.event_type,
          conversions.external_event_id,
          conversions.idempotency_key,
          conversions.status,
          conversions.rejection_reason,
          conversions.occurred_at,
          conversions.received_at,
          conversions.finalized_at,
          conversions.advertiser_payout::text AS advertiser_payout,
          conversions.publisher_payout::text AS publisher_payout,
          conversions.publisher_payout_source,
          conversions.publisher_tier,
          conversions.publisher_tier_percent,
          conversions.assignment_override_amount::text AS assignment_override_amount,
          conversions.conversion_visibility_percent,
          conversions.conversion_visible_to_publisher,
          conversions.publisher_postback_percent,
          conversions.assignment_postback_percent,
          conversions.effective_postback_percent,
          conversions.postback_eligible,
          conversions.created_at,
          conversions.updated_at
       FROM conversions
       JOIN organizations ON organizations.id = conversions.organization_id
       JOIN advertisers ON advertisers.id = conversions.advertiser_id
       LEFT JOIN offer_assignments assignment_entities ON assignment_entities.id = conversions.offer_assignment_id
       LEFT JOIN offers offer_entities ON offer_entities.id = conversions.offer_id
       LEFT JOIN publishers ON publishers.id = conversions.publisher_id
       WHERE conversions.id = $1
       LIMIT 1`,
      [conversionId]
    );
  }

  async findPayoutById(payoutId: string) {
    return this.findOne<InternalPayoutDetailRecord>(
      `SELECT payouts.id,
          payouts.batch_id,
          payout_batches.status AS batch_status,
          payouts.organization_id,
          organizations.name AS organization_name,
          payouts.conversion_id,
          payouts.click_id,
          payouts.offer_id,
          offers.name AS offer_name,
          payouts.offer_assignment_id,
          payouts.publisher_id,
          publishers.name AS publisher_name,
          payouts.advertiser_id,
          advertisers.name AS advertiser_name,
          payouts.event_type,
          payouts.source_surface,
          payouts.finalized_at,
          payouts.advertiser_payout::text AS advertiser_payout,
          payouts.publisher_payout::text AS publisher_payout,
          payouts.publisher_payout_source,
          payouts.publisher_tier,
          payouts.publisher_tier_percent,
          payouts.assignment_override_amount::text AS assignment_override_amount,
          payouts.created_at
       FROM payouts
       JOIN payout_batches ON payout_batches.id = payouts.batch_id
       JOIN organizations ON organizations.id = payouts.organization_id
       JOIN offers ON offers.id = payouts.offer_id
       JOIN publishers ON publishers.id = payouts.publisher_id
       JOIN advertisers ON advertisers.id = payouts.advertiser_id
       WHERE payouts.id = $1
       LIMIT 1`,
      [payoutId]
    );
  }

  async findPayoutBatchById(batchId: string) {
    return this.findOne<InternalPayoutBatchDetailRecord>(
      `SELECT payout_batches.id,
          payout_batches.organization_id,
          organizations.name AS organization_name,
          payout_batches.status,
          payout_batches.approved_at,
          payout_batches.exported_at,
          payout_batches.reconciled_at,
          COALESCE(SUM(payouts.publisher_payout), 0)::text AS original_publisher_total,
          COALESCE(
            SUM(
              payouts.publisher_payout
              + COALESCE(adjustment_totals.positive_total, 0)
              - COALESCE(adjustment_totals.negative_total, 0)
            ),
            0
          )::text AS effective_publisher_total,
          COUNT(payouts.id)::integer AS payout_count,
          payout_batches.created_at,
          payout_batches.updated_at
       FROM payout_batches
       JOIN organizations ON organizations.id = payout_batches.organization_id
       LEFT JOIN payouts ON payouts.batch_id = payout_batches.id
       LEFT JOIN (
         SELECT payout_id,
           SUM(CASE WHEN adjustment_type = 'positive' THEN adjustment_amount ELSE 0 END) AS positive_total,
           SUM(CASE WHEN adjustment_type = 'negative' THEN adjustment_amount ELSE 0 END) AS negative_total
         FROM payout_adjustments
         GROUP BY payout_id
       ) adjustment_totals ON adjustment_totals.payout_id = payouts.id
       WHERE payout_batches.id = $1
       GROUP BY payout_batches.id,
         payout_batches.organization_id,
         organizations.name,
         payout_batches.status,
         payout_batches.approved_at,
         payout_batches.exported_at,
         payout_batches.reconciled_at,
         payout_batches.created_at,
         payout_batches.updated_at
       LIMIT 1`,
      [batchId]
    );
  }

  async findPayoutAdjustmentById(adjustmentId: string) {
    return this.findOne<InternalPayoutAdjustmentDetailRecord>(
      `SELECT payout_adjustments.id,
          payout_adjustments.organization_id,
          organizations.name AS organization_name,
          payout_adjustments.payout_id,
          payout_adjustments.batch_id,
          payout_adjustments.conversion_id,
          payout_adjustments.publisher_id,
          publishers.name AS publisher_name,
          payout_adjustments.original_publisher_payout::text AS original_publisher_payout,
          payout_adjustments.adjustment_type,
          payout_adjustments.adjustment_amount::text AS adjustment_amount,
          payout_adjustments.reason,
          payout_adjustments.created_by_membership_id,
          payout_adjustments.created_at
       FROM payout_adjustments
       JOIN organizations ON organizations.id = payout_adjustments.organization_id
       JOIN publishers ON publishers.id = payout_adjustments.publisher_id
       WHERE payout_adjustments.id = $1
       LIMIT 1`,
      [adjustmentId]
    );
  }

  async findSubscriptionById(subscriptionId: string) {
    return this.findOne<InternalSubscriptionDetailRecord>(
      `SELECT subscriptions.id,
          subscriptions.organization_id,
          organizations.name AS organization_name,
          subscriptions.plan_id,
          plans.code AS plan_code,
          plans.name AS plan_name,
          plans.status AS plan_status,
          subscriptions.status,
          subscriptions.trial_starts_at,
          subscriptions.trial_ends_at,
          subscriptions.current_period_starts_at,
          subscriptions.current_period_ends_at,
          subscriptions.suspended_at,
          subscriptions.cancelled_at,
          subscriptions.expired_at,
          subscriptions.created_at,
          subscriptions.updated_at
       FROM subscriptions
       JOIN organizations ON organizations.id = subscriptions.organization_id
       JOIN plans ON plans.id = subscriptions.plan_id
       WHERE subscriptions.id = $1
       LIMIT 1`,
      [subscriptionId]
    );
  }

  private async findOne<T extends QueryResultRow>(query: string, values: unknown[]) {
    const result = await this.database.query<T>(query, values);
    return result.rows[0] ?? null;
  }

  private async listWithCount<T extends QueryResultRow>(input: {
    selectClause: string;
    fromClause: string;
    whereClauses: string[];
    values: unknown[];
    orderBy: string;
    limit: number;
    offset: number;
  }): Promise<{ rows: T[] } & InternalPaginationResult> {
    const whereClause =
      input.whereClauses.length > 0 ? `WHERE ${input.whereClauses.join(' AND ')}` : '';
    const countResult = await this.database.query<{ total_rows: string }>(
      `SELECT COUNT(*)::text AS total_rows
       ${input.fromClause}
       ${whereClause}`,
      input.values
    );
    const rowsResult = await this.database.query<T>(
      `${input.selectClause}
       ${input.fromClause}
       ${whereClause}
       ORDER BY ${input.orderBy}
       LIMIT $${input.values.length + 1}
       OFFSET $${input.values.length + 2}`,
      [...input.values, input.limit, input.offset]
    );

    return {
      rows: rowsResult.rows,
      totalRows: Number(countResult.rows[0]?.total_rows ?? 0)
    };
  }
}

function likePattern(value: string) {
  return `%${value.trim().toLowerCase()}%`;
}

function searchSortColumn(sortBy: InternalSearchFilters['sortBy']) {
  switch (sortBy) {
    case 'entity_type':
      return 'entity_type';
    case 'public_id':
      return 'public_id';
    case 'display_label':
    default:
      return 'display_label';
  }
}

function organizationSortColumn(sortBy: InternalOrganizationListFilters['sortBy']) {
  return sortBy === 'created_at' ? 'created_at' : 'name';
}

function userSortColumn(sortBy: InternalUserListFilters['sortBy']) {
  return sortBy === 'created_at' ? 'created_at' : 'email';
}

function searchUnionQuery(queryParamPlaceholder: string) {
  return `
    SELECT 'organization'::text AS entity_type,
      organizations.id AS public_id,
      organizations.name AS display_label,
      NULL::text AS summary_text
    FROM organizations
    WHERE LOWER(organizations.name) LIKE ${queryParamPlaceholder}
       OR LOWER(organizations.id) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'user'::text AS entity_type,
      users.id AS public_id,
      users.email AS display_label,
      CASE WHEN users.email_verified_at IS NULL THEN 'email not verified' ELSE 'email verified' END AS summary_text
    FROM users
    WHERE LOWER(users.email) LIKE ${queryParamPlaceholder}
       OR LOWER(users.id) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'membership'::text AS entity_type,
      memberships.id AS public_id,
      users.email AS display_label,
      memberships.role || ' @ ' || organizations.name AS summary_text
    FROM memberships
    JOIN users ON users.id = memberships.user_id
    JOIN organizations ON organizations.id = memberships.organization_id
    WHERE LOWER(memberships.id) LIKE ${queryParamPlaceholder}
       OR LOWER(users.email) LIKE ${queryParamPlaceholder}
       OR LOWER(organizations.name) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'publisher'::text AS entity_type,
      publishers.id AS public_id,
      publishers.name AS display_label,
      organizations.name AS summary_text
    FROM publishers
    JOIN organizations ON organizations.id = publishers.organization_id
    WHERE LOWER(publishers.id) LIKE ${queryParamPlaceholder}
       OR LOWER(publishers.name) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'advertiser'::text AS entity_type,
      advertisers.id AS public_id,
      advertisers.name AS display_label,
      organizations.name AS summary_text
    FROM advertisers
    JOIN organizations ON organizations.id = advertisers.organization_id
    WHERE LOWER(advertisers.id) LIKE ${queryParamPlaceholder}
       OR LOWER(advertisers.name) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'offer'::text AS entity_type,
      offers.id AS public_id,
      offers.name AS display_label,
      advertisers.name AS summary_text
    FROM offers
    JOIN advertisers ON advertisers.id = offers.advertiser_id
    WHERE LOWER(offers.id) LIKE ${queryParamPlaceholder}
       OR LOWER(offers.name) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'offer_assignment'::text AS entity_type,
      offer_assignments.id AS public_id,
      offers.name || ' -> ' || publishers.name AS display_label,
      offer_assignments.status AS summary_text
    FROM offer_assignments
    JOIN offers ON offers.id = offer_assignments.offer_id
    JOIN publishers ON publishers.id = offer_assignments.publisher_id
    WHERE LOWER(offer_assignments.id) LIKE ${queryParamPlaceholder}
       OR LOWER(offers.name) LIKE ${queryParamPlaceholder}
       OR LOWER(publishers.name) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'click'::text AS entity_type,
      clicks.id AS public_id,
      clicks.id AS display_label,
      advertisers.name || ' / ' || publishers.name AS summary_text
    FROM clicks
    JOIN advertisers ON advertisers.id = clicks.advertiser_id
    JOIN publishers ON publishers.id = clicks.publisher_id
    WHERE LOWER(clicks.id) LIKE ${queryParamPlaceholder}
       OR LOWER(clicks.request_id) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'conversion'::text AS entity_type,
      conversions.id AS public_id,
      conversions.event_type AS display_label,
      COALESCE(conversions.external_event_id, conversions.idempotency_key, conversions.id) AS summary_text
    FROM conversions
    WHERE LOWER(conversions.id) LIKE ${queryParamPlaceholder}
       OR LOWER(conversions.event_type) LIKE ${queryParamPlaceholder}
       OR LOWER(COALESCE(conversions.external_event_id, '')) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'payout'::text AS entity_type,
      payouts.id AS public_id,
      payouts.id AS display_label,
      payouts.event_type AS summary_text
    FROM payouts
    WHERE LOWER(payouts.id) LIKE ${queryParamPlaceholder}
       OR LOWER(payouts.conversion_id) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'payout_batch'::text AS entity_type,
      payout_batches.id AS public_id,
      payout_batches.id AS display_label,
      payout_batches.status AS summary_text
    FROM payout_batches
    WHERE LOWER(payout_batches.id) LIKE ${queryParamPlaceholder}
       OR LOWER(payout_batches.status) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'payout_adjustment'::text AS entity_type,
      payout_adjustments.id AS public_id,
      payout_adjustments.reason AS display_label,
      payout_adjustments.adjustment_type AS summary_text
    FROM payout_adjustments
    WHERE LOWER(payout_adjustments.id) LIKE ${queryParamPlaceholder}
       OR LOWER(payout_adjustments.reason) LIKE ${queryParamPlaceholder}

    UNION ALL

    SELECT 'subscription'::text AS entity_type,
      subscriptions.id AS public_id,
      plans.name AS display_label,
      subscriptions.status AS summary_text
    FROM subscriptions
    JOIN plans ON plans.id = subscriptions.plan_id
    WHERE LOWER(subscriptions.id) LIKE ${queryParamPlaceholder}
       OR LOWER(plans.name) LIKE ${queryParamPlaceholder}
       OR LOWER(plans.code) LIKE ${queryParamPlaceholder}
  `;
}
