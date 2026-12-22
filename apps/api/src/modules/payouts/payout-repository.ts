import type { Database, Queryable } from '../../platform/database/database.js';
import type {
  PayoutAuditLogRecord,
  PayoutAdjustmentRecord,
  PayoutAdjustmentWithRelationsRecord,
  PayoutBatchRecord,
  PayoutBatchSummaryRecord,
  PayoutEligibleConversionRecord,
  PayoutWithRelationsRecord
} from './payout-types.js';

export class PayoutRepository {
  constructor(private readonly database: Database) {}

  async withTransaction<Result>(callback: (repository: PayoutRepository) => Promise<Result>) {
    return this.database.withTransaction((client) =>
      callback(new PayoutRepository(transactionalDatabase(client)))
    );
  }

  async lockAdvertisers(organizationId: string) {
    const result = await this.database.query<{id: string}>(
      'SELECT id FROM advertisers WHERE organization_id=$1 ORDER BY id FOR UPDATE',
      [organizationId]
    );
    return result.rows.map(row => row.id);
  }
  async listEligibleFinalizedConversions(organizationId: string, lockedAdvertisers?: string[]) {
    // Partners added after the lock snapshot belong to the next batch. Their
    // conversions must not enter this batch without the matching source lock.
    if (lockedAdvertisers?.length === 0) return [];
    const sourceFilter = lockedAdvertisers
      ? ' AND conversions.advertiser_id IN (' + lockedAdvertisers.map((_, index) => '$' + (index + 2)).join(',') + ')'
      : '';

    const result = await this.database.query<PayoutEligibleConversionRecord>(
      `SELECT conversions.id AS conversion_id,
          conversions.click_id,
          conversions.offer_id,
          conversions.offer_assignment_id,
          conversions.publisher_id,
          conversions.advertiser_id,
          conversions.event_type,
          conversions.source_surface,
          conversions.finalized_at,
          conversions.advertiser_payout::text AS advertiser_payout,
          conversions.publisher_payout::text AS publisher_payout,
          conversions.publisher_payout_source,
          conversions.publisher_tier,
          conversions.publisher_tier_percent,
          conversions.assignment_override_amount::text AS assignment_override_amount,
          advertisers.name AS advertiser_name,
          offers.name AS offer_name,
          publishers.name AS publisher_name
       FROM conversions
       LEFT JOIN traffic_reviews ON traffic_reviews.conversion_id=conversions.id
       INNER JOIN advertisers ON advertisers.id = conversions.advertiser_id
       INNER JOIN offers ON offers.id = conversions.offer_id
       INNER JOIN publishers ON publishers.id = conversions.publisher_id
       WHERE conversions.organization_id = $1
         AND conversions.status = 'finalized' AND conversions.approval_status='approved' AND conversions.verification_state IN ('not_required','verified') AND (traffic_reviews.state IS NULL OR traffic_reviews.state IN ('watch','released'))
       ${sourceFilter}
       ORDER BY conversions.finalized_at ASC, conversions.id ASC`,
      [organizationId, ...(lockedAdvertisers ?? [])]
    );

    const eligible: PayoutEligibleConversionRecord[] = [];

    for (const row of result.rows) {
      if (
        !row.click_id ||
        !row.offer_id ||
        !row.offer_assignment_id ||
        !row.publisher_id ||
        !row.finalized_at
      ) {
        continue;
      }

      const payout = await this.findPayoutRowByConversionId(row.conversion_id);

      if (!payout) {
        eligible.push(row);
      }
    }

    return eligible;
  }

  async createBatch(batch: {
    id: string;
    organizationId: string;
    status: 'draft';
  }) {
    const result = await this.database.query<PayoutBatchRecord>(
      `INSERT INTO payout_batches (id, organization_id, status)
       VALUES ($1, $2, $3)
       RETURNING id, organization_id, status, approved_at, exported_at, reconciled_at, created_at, updated_at`,
      [batch.id, batch.organizationId, batch.status]
    );

    return result.rows[0];
  }

  async createPayouts(
    organizationId: string,
    batchId: string,
    payouts: Array<{
      id: string;
      conversionId: string;
      clickId: string;
      offerId: string;
      offerAssignmentId: string;
      publisherId: string;
      advertiserId: string;
      eventType: string;
      sourceSurface: 'ingest' | 'gpixel' | 'goal';
      finalizedAt: Date;
      advertiserPayout: string;
      publisherPayout: string;
      publisherPayoutSource: 'assignment_override' | 'publisher_tier';
      publisherTier: 'tier_1' | 'tier_2' | 'tier_3' | 'tier_4';
      publisherTierPercent: number;
      assignmentOverrideAmount: string | null;
    }>
  ) {
    for (const payout of payouts) {
      await this.database.query(
        `INSERT INTO payouts (
           id,
           batch_id,
           organization_id,
           conversion_id,
           click_id,
           offer_id,
           offer_assignment_id,
           publisher_id,
           advertiser_id,
           event_type,
           source_surface,
           finalized_at,
           advertiser_payout,
           publisher_payout,
           publisher_payout_source,
           publisher_tier,
           publisher_tier_percent,
           assignment_override_amount
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9,
           $10, $11, $12, CAST($13 AS NUMERIC), CAST($14 AS NUMERIC),
           $15, $16, $17, CAST($18 AS NUMERIC)
         )`,
        [
          payout.id,
          batchId,
          organizationId,
          payout.conversionId,
          payout.clickId,
          payout.offerId,
          payout.offerAssignmentId,
          payout.publisherId,
          payout.advertiserId,
          payout.eventType,
          payout.sourceSurface,
          payout.finalizedAt,
          payout.advertiserPayout,
          payout.publisherPayout,
          payout.publisherPayoutSource,
          payout.publisherTier,
          payout.publisherTierPercent,
          payout.assignmentOverrideAmount
        ]
      );
    }
  }

  async listBatches(
    organizationId: string,
    status: 'draft' | 'approved' | 'exported' | 'reconciled' | 'all'
  ) {
    const values: unknown[] = [organizationId];
    const whereClauses = ['payout_batches.organization_id = $1'];

    if (status !== 'all') {
      values.push(status);
      whereClauses.push(`payout_batches.status = $${values.length}`);
    }

    const result = await this.database.query<PayoutBatchSummaryRecord>(
      `${baseBatchSummarySelect()}
       WHERE ${whereClauses.join(' AND ')}
       GROUP BY payout_batches.id,
         payout_batches.organization_id,
         payout_batches.status,
         payout_batches.approved_at,
         payout_batches.exported_at,
         payout_batches.reconciled_at,
         payout_batches.created_at,
         payout_batches.updated_at
       ORDER BY payout_batches.created_at DESC, payout_batches.id DESC`,
      values
    );

    return result.rows;
  }

  async findBatchSummary(organizationId: string, batchId: string) {
    const result = await this.database.query<PayoutBatchSummaryRecord>(
      `${baseBatchSummarySelect()}
       WHERE payout_batches.organization_id = $1
         AND payout_batches.id = $2
       GROUP BY payout_batches.id,
         payout_batches.organization_id,
         payout_batches.status,
         payout_batches.approved_at,
         payout_batches.exported_at,
         payout_batches.reconciled_at,
         payout_batches.created_at,
         payout_batches.updated_at
       LIMIT 1`,
      [organizationId, batchId]
    );

    return result.rows[0] ?? null;
  }

  async listBatchPayouts(batchId: string) {
    const result = await this.database.query<PayoutWithRelationsRecord>(
      `${basePayoutSelect()}
       WHERE payouts.batch_id = $1
       ORDER BY payouts.created_at ASC, payouts.id ASC`,
      [batchId]
    );

    return result.rows;
  }

  async listPayouts(organizationId: string, filters: { batchId?: string }) {
    const values: unknown[] = [organizationId];
    const whereClauses = ['payouts.organization_id = $1'];

    if (filters.batchId) {
      values.push(filters.batchId);
      whereClauses.push(`payouts.batch_id = $${values.length}`);
    }

    const result = await this.database.query<PayoutWithRelationsRecord>(
      `${basePayoutSelect()}
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY payouts.created_at DESC, payouts.id DESC`,
      values
    );

    return result.rows;
  }

  async findPayout(organizationId: string, payoutId: string) {
    const result = await this.database.query<PayoutWithRelationsRecord>(
      `${basePayoutSelect()}
       WHERE payouts.organization_id = $1
         AND payouts.id = $2
       LIMIT 1`,
      [organizationId, payoutId]
    );

    return result.rows[0] ?? null;
  }

  async findPayoutRowByConversionId(conversionId: string) {
    const result = await this.database.query<{ id: string }>(
      `SELECT id
       FROM payouts
       WHERE conversion_id = $1
       LIMIT 1`,
      [conversionId]
    );

    return result.rows[0] ?? null;
  }

  async createPayoutAdjustment(adjustment: {
    id: string;
    organizationId: string;
    payoutId: string;
    batchId: string;
    conversionId: string;
    publisherId: string;
    originalPublisherPayout: string;
    adjustmentType: 'positive' | 'negative';
    adjustmentAmount: string;
    reason: string;
    createdByMembershipId: string;
  }) {
    const result = await this.database.query<PayoutAdjustmentRecord>(
      `INSERT INTO payout_adjustments (
         id,
         organization_id,
         payout_id,
         batch_id,
         conversion_id,
         publisher_id,
         original_publisher_payout,
         adjustment_type,
         adjustment_amount,
         reason,
         created_by_membership_id
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, CAST($7 AS NUMERIC), $8, CAST($9 AS NUMERIC), $10, $11
       )
       RETURNING id,
         organization_id,
         payout_id,
         batch_id,
         conversion_id,
         publisher_id,
         original_publisher_payout::text AS original_publisher_payout,
         adjustment_type,
         adjustment_amount::text AS adjustment_amount,
         reason,
         created_by_membership_id,
         created_at`,
      [
        adjustment.id,
        adjustment.organizationId,
        adjustment.payoutId,
        adjustment.batchId,
        adjustment.conversionId,
        adjustment.publisherId,
        adjustment.originalPublisherPayout,
        adjustment.adjustmentType,
        adjustment.adjustmentAmount,
        adjustment.reason,
        adjustment.createdByMembershipId
      ]
    );

    return result.rows[0];
  }

  async listAdjustments(
    organizationId: string,
    filters: { payoutId?: string; batchId?: string }
  ) {
    const values: unknown[] = [organizationId];
    const whereClauses = ['payout_adjustments.organization_id = $1'];

    if (filters.payoutId) {
      values.push(filters.payoutId);
      whereClauses.push(`payout_adjustments.payout_id = $${values.length}`);
    }

    if (filters.batchId) {
      values.push(filters.batchId);
      whereClauses.push(`payout_adjustments.batch_id = $${values.length}`);
    }

    const result = await this.database.query<PayoutAdjustmentWithRelationsRecord>(
      `${baseAdjustmentSelect()}
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY payout_adjustments.created_at ASC, payout_adjustments.id ASC`,
      values
    );

    return result.rows;
  }

  async findAdjustment(organizationId: string, adjustmentId: string) {
    const result = await this.database.query<PayoutAdjustmentWithRelationsRecord>(
      `${baseAdjustmentSelect()}
       WHERE payout_adjustments.organization_id = $1
         AND payout_adjustments.id = $2
       LIMIT 1`,
      [organizationId, adjustmentId]
    );

    return result.rows[0] ?? null;
  }

  async listAdjustmentsByPayoutId(organizationId: string, payoutId: string) {
    const result = await this.database.query<PayoutAdjustmentRecord>(
      `SELECT payout_adjustments.id,
          payout_adjustments.organization_id,
          payout_adjustments.payout_id,
          payout_adjustments.batch_id,
          payout_adjustments.conversion_id,
          payout_adjustments.publisher_id,
          payout_adjustments.original_publisher_payout::text AS original_publisher_payout,
          payout_adjustments.adjustment_type,
          payout_adjustments.adjustment_amount::text AS adjustment_amount,
          payout_adjustments.reason,
          payout_adjustments.created_by_membership_id,
          payout_adjustments.created_at
       FROM payout_adjustments
       WHERE payout_adjustments.organization_id = $1
         AND payout_adjustments.payout_id = $2
       ORDER BY payout_adjustments.created_at ASC, payout_adjustments.id ASC`,
      [organizationId, payoutId]
    );

    return result.rows;
  }

  async approveBatch(batchId: string, approvedAt: Date) {
    const result = await this.database.query<PayoutBatchRecord>(
      `UPDATE payout_batches
       SET status = 'approved',
           approved_at = $2,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, organization_id, status, approved_at, exported_at, reconciled_at, created_at, updated_at`,
      [batchId, approvedAt]
    );

    return result.rows[0] ?? null;
  }

  async exportBatch(batchId: string, exportedAt: Date) {
    const result = await this.database.query<PayoutBatchRecord>(
      `UPDATE payout_batches
       SET status = 'exported',
           exported_at = $2,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, organization_id, status, approved_at, exported_at, reconciled_at, created_at, updated_at`,
      [batchId, exportedAt]
    );

    return result.rows[0] ?? null;
  }

  async reconcileBatch(batchId: string, reconciledAt: Date) {
    const result = await this.database.query<PayoutBatchRecord>(
      `UPDATE payout_batches
       SET status = 'reconciled',
           reconciled_at = $2,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, organization_id, status, approved_at, exported_at, reconciled_at, created_at, updated_at`,
      [batchId, reconciledAt]
    );

    return result.rows[0] ?? null;
  }

  async deleteDraftBatch(batchId: string) {
    await this.database.query('DELETE FROM payout_batches WHERE id = $1', [batchId]);
  }

  async lockPayout(organizationId:string,id:string){
    await this.database.query('SELECT id FROM payouts WHERE organization_id=$1 AND id=$2 FOR UPDATE',[organizationId,id]);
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
    const result = await this.database.query<PayoutAuditLogRecord>(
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
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, organization_id, actor_user_id, actor_membership_id, action, entity_type, entity_id, details, created_at`,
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

    return result.rows[0];
  }
}

function baseBatchSummarySelect() {
  return `SELECT payout_batches.id,
      payout_batches.organization_id,
      payout_batches.status,
      payout_batches.approved_at,
      payout_batches.exported_at,
      payout_batches.reconciled_at,
      payout_batches.created_at,
      payout_batches.updated_at,
      COUNT(payouts.id)::int AS payout_count,
      COALESCE(SUM(payouts.advertiser_payout), 0)::text AS advertiser_payout_total,
      COALESCE(SUM(payouts.publisher_payout), 0)::text AS original_publisher_total,
      COALESCE(
        SUM(
          payouts.publisher_payout
          + COALESCE(payout_adjustment_summary.positive_adjustments_total, 0)
          - COALESCE(payout_adjustment_summary.negative_adjustments_total, 0)
        ),
        0
      )::text AS effective_publisher_total
   FROM payout_batches
   LEFT JOIN payouts ON payouts.batch_id = payout_batches.id
   LEFT JOIN (
     SELECT payout_id,
       COALESCE(SUM(CASE WHEN adjustment_type = 'positive' THEN adjustment_amount ELSE 0 END), 0) AS positive_adjustments_total,
       COALESCE(SUM(CASE WHEN adjustment_type = 'negative' THEN adjustment_amount ELSE 0 END), 0) AS negative_adjustments_total
     FROM payout_adjustments
     GROUP BY payout_id
   ) AS payout_adjustment_summary ON payout_adjustment_summary.payout_id = payouts.id`;
}

function basePayoutSelect() {
  return `SELECT payouts.id,
      payouts.batch_id,
      payouts.organization_id,
      payouts.conversion_id,
      payouts.click_id,
      payouts.offer_id,
      payouts.offer_assignment_id,
      payouts.publisher_id,
      payouts.advertiser_id,
      payouts.event_type,
      payouts.source_surface,
      payouts.finalized_at,
      payouts.advertiser_payout::text AS advertiser_payout,
      payouts.publisher_payout::text AS publisher_payout,
      payouts.publisher_payout_source,
      payouts.publisher_tier,
      payouts.publisher_tier_percent,
      payouts.assignment_override_amount::text AS assignment_override_amount,
      (payouts.publisher_payout + COALESCE(payout_adjustment_summary.positive_adjustments_total, 0)
        - COALESCE(payout_adjustment_summary.negative_adjustments_total, 0))::text AS effective_publisher_payout,
      payouts.created_at,
      payout_batches.status AS batch_status,
      advertisers.name AS advertiser_name,
      offers.name AS offer_name,
      publishers.name AS publisher_name
   FROM payouts
   INNER JOIN payout_batches ON payout_batches.id = payouts.batch_id
   INNER JOIN advertisers ON advertisers.id = payouts.advertiser_id
   INNER JOIN offers ON offers.id = payouts.offer_id
   INNER JOIN publishers ON publishers.id = payouts.publisher_id
   LEFT JOIN (
     SELECT payout_id,
       COALESCE(SUM(CASE WHEN adjustment_type = 'positive' THEN adjustment_amount ELSE 0 END), 0) AS positive_adjustments_total,
       COALESCE(SUM(CASE WHEN adjustment_type = 'negative' THEN adjustment_amount ELSE 0 END), 0) AS negative_adjustments_total
     FROM payout_adjustments
     GROUP BY payout_id
   ) AS payout_adjustment_summary ON payout_adjustment_summary.payout_id = payouts.id`;
}

function baseAdjustmentSelect() {
  return `SELECT payout_adjustments.id,
      payout_adjustments.organization_id,
      payout_adjustments.payout_id,
      payout_adjustments.batch_id,
      payout_adjustments.conversion_id,
      payout_adjustments.publisher_id,
      payout_adjustments.original_publisher_payout::text AS original_publisher_payout,
      payout_adjustments.adjustment_type,
      payout_adjustments.adjustment_amount::text AS adjustment_amount,
      payout_adjustments.reason,
      payout_adjustments.created_by_membership_id,
      payout_adjustments.created_at,
      payout_batches.status AS payout_batch_status,
      advertisers.name AS advertiser_name,
      offers.name AS offer_name,
      publishers.name AS publisher_name,
      (payouts.publisher_payout + COALESCE(payout_adjustment_summary.positive_adjustments_total, 0)
        - COALESCE(payout_adjustment_summary.negative_adjustments_total, 0))::text AS effective_publisher_payout
   FROM payout_adjustments
   INNER JOIN payouts ON payouts.id = payout_adjustments.payout_id
   INNER JOIN payout_batches ON payout_batches.id = payout_adjustments.batch_id
   INNER JOIN advertisers ON advertisers.id = payouts.advertiser_id
   INNER JOIN offers ON offers.id = payouts.offer_id
   INNER JOIN publishers ON publishers.id = payouts.publisher_id
   LEFT JOIN (
     SELECT payout_id,
       COALESCE(SUM(CASE WHEN adjustment_type = 'positive' THEN adjustment_amount ELSE 0 END), 0) AS positive_adjustments_total,
       COALESCE(SUM(CASE WHEN adjustment_type = 'negative' THEN adjustment_amount ELSE 0 END), 0) AS negative_adjustments_total
     FROM payout_adjustments
     GROUP BY payout_id
   ) AS payout_adjustment_summary ON payout_adjustment_summary.payout_id = payouts.id`;
}

function transactionalDatabase(client: Queryable): Database {
  return {
    query(queryText, values) {
      return client.query(queryText, values);
    },
    withTransaction() {
      throw new Error('Nested transactions are not supported in payout repository');
    },
    async close() {}
  };
}
