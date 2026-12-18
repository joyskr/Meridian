import type { Database } from '../../platform/database/database.js';
import type {
  ConversionReportDimension,
  ConversionReportRowRecord,
  FinancialReportDimension,
  FinancialReportRowRecord,
  PayoutBatchReportDimension,
  PayoutBatchReportRowRecord,
  ReportBucket,
  ReportDateRange,
  TrafficReportDimension,
  TrafficReportRowRecord
} from './report-types.js';

type DimensionValue = {
  id: string | null;
  name: string | null;
};

type AggregatedTrafficRow = {
  bucketStart: string;
  dimensionId: string | null;
  dimensionName: string | null;
  clickCount: number;
  uniqueHashes: Set<string>;
};

type AggregatedConversionRow = {
  bucketStart: string;
  dimensionId: string | null;
  dimensionName: string | null;
  clickCount: number;
  receivedConversionCount: number;
  finalizedConversionCount: number;
  rejectedConversionCount: number;
};

type AggregatedFinancialRow = {
  bucketStart: string;
  dimensionId: string | null;
  dimensionName: string | null;
  clickCount: number;
  advertiserPayoutCents: number;
  originalPublisherPayoutCents: number;
  positiveAdjustmentCents: number;
  negativeAdjustmentCents: number;
};

export class ReportRepository {
  constructor(private readonly database: Database) {}

  async listTrafficReportRows(
    organizationId: string,
    input: {
      bucket: ReportBucket;
      dimension: TrafficReportDimension;
      start_date?: string;
      end_date?: string;
    }
  ) {
    const dimension = trafficDimensionConfig(input.dimension);
    const joins = dimension.joins.join('\n');
    const result = await this.database.query<{
      clicked_at: string | Date;
      request_ip_hash: string | null;
      dimension_id: string | null;
      dimension_name: string | null;
    }>(
      `SELECT clicks.clicked_at,
          clicks.request_ip_hash,
          ${dimension.idExpression} AS dimension_id,
          ${dimension.nameExpression} AS dimension_name
       FROM clicks
       ${joins}
       WHERE clicks.organization_id = $1
       ORDER BY clicks.clicked_at ASC`,
      [organizationId]
    );

    const groupedRows = new Map<string, AggregatedTrafficRow>();

    for (const row of result.rows) {
      if (!isTimestampInRange(row.clicked_at, input)) {
        continue;
      }

      const bucketStart = bucketStartFor(row.clicked_at, input.bucket);
      const dimensionId = row.dimension_id;
      const dimensionName = row.dimension_name;
      const groupKey = groupKeyFor(bucketStart, dimensionId, dimensionName);
      const existing = groupedRows.get(groupKey);

      if (existing) {
        existing.clickCount += 1;

        if (row.request_ip_hash) {
          existing.uniqueHashes.add(row.request_ip_hash);
        }

        continue;
      }

      groupedRows.set(groupKey, {
        bucketStart,
        dimensionId,
        dimensionName,
        clickCount: 1,
        uniqueHashes: row.request_ip_hash ? new Set([row.request_ip_hash]) : new Set()
      });
    }

    return [...groupedRows.values()]
      .map<TrafficReportRowRecord>((row) => ({
        bucket_start: row.bucketStart,
        dimension_id: row.dimensionId,
        dimension_name: row.dimensionName,
        click_count: row.clickCount,
        unique_click_count: row.uniqueHashes.size
      }))
      .sort(compareBucketedRows);
  }

  async listConversionReportRows(
    organizationId: string,
    input: {
      bucket: ReportBucket;
      dimension: ConversionReportDimension;
      start_date?: string;
      end_date?: string;
    }
  ) {
    const clickCounts = await this.loadClickCountsByDimension(
      organizationId,
      input.bucket,
      input.dimension,
      input
    );

    const conversionRows = await this.loadConversionRows(organizationId, input.dimension);
    const groupedRows = new Map<string, AggregatedConversionRow>();

    for (const row of conversionRows) {
      const dimensionValue = conversionDimensionValue(row, input.dimension);

      if (row.received_at && isTimestampInRange(row.received_at, input)) {
        const bucketStart = bucketStartFor(row.received_at, input.bucket);
        const clickCount = clickCountFor(
          clickCounts,
          input.dimension,
          bucketStart,
          dimensionValue.id,
          dimensionValue.name
        );
        const existing = ensureGroupedConversionRow(
          groupedRows,
          bucketStart,
          dimensionValue,
          clickCount
        );

        existing.receivedConversionCount += 1;

        if (row.status === 'rejected') {
          existing.rejectedConversionCount += 1;
        }
      }

      if (
        row.status === 'finalized' &&
        row.finalized_at &&
        isTimestampInRange(row.finalized_at, input)
      ) {
        const bucketStart = bucketStartFor(row.finalized_at, input.bucket);
        const clickCount = clickCountFor(
          clickCounts,
          input.dimension,
          bucketStart,
          dimensionValue.id,
          dimensionValue.name
        );
        const existing = ensureGroupedConversionRow(
          groupedRows,
          bucketStart,
          dimensionValue,
          clickCount
        );

        existing.finalizedConversionCount += 1;
      }
    }

    if (input.dimension !== 'event_type') {
      for (const [key, clickCount] of clickCounts.entries()) {
        const { bucketStart, dimensionId, dimensionName } = parseGroupKey(key);
        ensureGroupedConversionRow(
          groupedRows,
          bucketStart,
          {
            id: dimensionId,
            name: dimensionName
          },
          clickCount
        );
      }
    }

    return [...groupedRows.values()]
      .map<ConversionReportRowRecord>((row) => ({
        bucket_start: row.bucketStart,
        dimension_id: row.dimensionId,
        dimension_name: row.dimensionName,
        click_count: row.clickCount,
        received_conversion_count: row.receivedConversionCount,
        finalized_conversion_count: row.finalizedConversionCount,
        rejected_conversion_count: row.rejectedConversionCount
      }))
      .sort(compareBucketedRows);
  }

  async listFinancialReportRows(
    organizationId: string,
    input: {
      bucket: ReportBucket;
      dimension: FinancialReportDimension;
      start_date?: string;
      end_date?: string;
    }
  ) {
    const clickCounts = await this.loadClickCountsByDimension(
      organizationId,
      input.bucket,
      input.dimension,
      input
    );
    const adjustmentsByPayoutId = await this.loadAdjustmentSumsByPayoutId(organizationId);
    const conversionRows = await this.loadFinancialConversionRows(organizationId, input.dimension);
    const groupedRows = new Map<string, AggregatedFinancialRow>();

    for (const row of conversionRows) {
      if (!row.finalized_at || !isTimestampInRange(row.finalized_at, input)) {
        continue;
      }

      const bucketStart = bucketStartFor(row.finalized_at, input.bucket);
      const dimensionValue = financialDimensionValue(row, input.dimension);
      const clickCount = clickCountFor(
        clickCounts,
        input.dimension,
        bucketStart,
        dimensionValue.id,
        dimensionValue.name
      );
      const existing = ensureGroupedFinancialRow(
        groupedRows,
        bucketStart,
        dimensionValue,
        clickCount
      );
      const adjustments = row.payout_id ? adjustmentsByPayoutId.get(row.payout_id) : undefined;

      existing.advertiserPayoutCents += moneyToCents(row.advertiser_payout);
      existing.originalPublisherPayoutCents += moneyToCents(row.publisher_payout);
      existing.positiveAdjustmentCents += adjustments?.positiveAdjustmentCents ?? 0;
      existing.negativeAdjustmentCents += adjustments?.negativeAdjustmentCents ?? 0;
    }

    if (input.dimension !== 'event_type') {
      for (const [key, clickCount] of clickCounts.entries()) {
        const { bucketStart, dimensionId, dimensionName } = parseGroupKey(key);
        ensureGroupedFinancialRow(
          groupedRows,
          bucketStart,
          {
            id: dimensionId,
            name: dimensionName
          },
          clickCount
        );
      }
    }

    return [...groupedRows.values()]
      .map<FinancialReportRowRecord>((row) => ({
        bucket_start: row.bucketStart,
        dimension_id: row.dimensionId,
        dimension_name: row.dimensionName,
        click_count: row.clickCount,
        advertiser_payout_total: centsToMoney(row.advertiserPayoutCents),
        original_publisher_payout_total: centsToMoney(row.originalPublisherPayoutCents),
        positive_adjustment_total: centsToMoney(row.positiveAdjustmentCents),
        negative_adjustment_total: centsToMoney(row.negativeAdjustmentCents)
      }))
      .sort(compareBucketedRows);
  }

  async listPayoutBatchReportRows(
    organizationId: string,
    input: {
      bucket: ReportBucket;
      dimension: PayoutBatchReportDimension;
      start_date?: string;
      end_date?: string;
    }
  ) {
    const result = await this.database.query<{
      id: string;
      status: string;
      approved_at: string | Date | null;
      exported_at: string | Date | null;
      reconciled_at: string | Date | null;
      created_at: string | Date;
    }>(
      `SELECT payout_batches.id,
          payout_batches.status,
          payout_batches.approved_at,
          payout_batches.exported_at,
          payout_batches.reconciled_at,
          payout_batches.created_at
       FROM payout_batches
       WHERE payout_batches.organization_id = $1`,
      [organizationId]
    );

    if (input.dimension === 'batch') {
      return result.rows
        .filter((row) =>
          timestampMatchesAnyRange(
            [row.approved_at, row.exported_at, row.reconciled_at],
            input
          )
        )
        .map<PayoutBatchReportRowRecord>((row) => ({
          bucket_start: null,
          batch_id: row.id,
          batch_status: row.status as PayoutBatchReportRowRecord['batch_status'],
          approved_at: row.approved_at,
          exported_at: row.exported_at,
          reconciled_at: row.reconciled_at,
          approved_batch_count: row.approved_at ? 1 : 0,
          exported_batch_count: row.exported_at ? 1 : 0,
          reconciled_batch_count: row.reconciled_at ? 1 : 0
        }))
        .sort((left, right) => {
          const leftTimestamp =
            left.reconciled_at ?? left.exported_at ?? left.approved_at ?? '';
          const rightTimestamp =
            right.reconciled_at ?? right.exported_at ?? right.approved_at ?? '';

          if (String(leftTimestamp) !== String(rightTimestamp)) {
            return String(leftTimestamp).localeCompare(String(rightTimestamp));
          }

          return (left.batch_id ?? '').localeCompare(right.batch_id ?? '');
        });
    }

    const groupedRows = new Map<
      string,
      {
        approvedBatchCount: number;
        exportedBatchCount: number;
        reconciledBatchCount: number;
      }
    >();

    for (const row of result.rows) {
      if (row.approved_at && isTimestampInRange(row.approved_at, input)) {
        incrementBatchMetric(groupedRows, bucketStartFor(row.approved_at, input.bucket), 'approvedBatchCount');
      }

      if (row.exported_at && isTimestampInRange(row.exported_at, input)) {
        incrementBatchMetric(groupedRows, bucketStartFor(row.exported_at, input.bucket), 'exportedBatchCount');
      }

      if (row.reconciled_at && isTimestampInRange(row.reconciled_at, input)) {
        incrementBatchMetric(
          groupedRows,
          bucketStartFor(row.reconciled_at, input.bucket),
          'reconciledBatchCount'
        );
      }
    }

    return [...groupedRows.entries()]
      .map<PayoutBatchReportRowRecord>(([bucketStart, row]) => ({
        bucket_start: bucketStart,
        batch_id: null,
        batch_status: null,
        approved_at: null,
        exported_at: null,
        reconciled_at: null,
        approved_batch_count: row.approvedBatchCount,
        exported_batch_count: row.exportedBatchCount,
        reconciled_batch_count: row.reconciledBatchCount
      }))
      .sort((left, right) => String(left.bucket_start).localeCompare(String(right.bucket_start)));
  }

  private async loadClickCountsByDimension(
    organizationId: string,
    bucket: ReportBucket,
    dimension: TrafficReportDimension | ConversionReportDimension | FinancialReportDimension,
    dateRange: ReportDateRange
  ) {
    const normalizedDimension = dimension === 'event_type' ? 'none' : dimension;
    const config = trafficDimensionConfig(normalizedDimension as TrafficReportDimension);
    const joins = config.joins.join('\n');
    const result = await this.database.query<{
      clicked_at: string | Date;
      dimension_id: string | null;
      dimension_name: string | null;
    }>(
      `SELECT clicks.clicked_at,
          ${config.idExpression} AS dimension_id,
          ${config.nameExpression} AS dimension_name
       FROM clicks
       ${joins}
       WHERE clicks.organization_id = $1`,
      [organizationId]
    );

    const groupedCounts = new Map<string, number>();

    for (const row of result.rows) {
      if (!isTimestampInRange(row.clicked_at, dateRange)) {
        continue;
      }

      const bucketStart = bucketStartFor(row.clicked_at, bucket);
      const key =
        dimension === 'event_type'
          ? groupKeyFor(bucketStart, null, null)
          : groupKeyFor(bucketStart, row.dimension_id, row.dimension_name);

      groupedCounts.set(key, (groupedCounts.get(key) ?? 0) + 1);
    }

    return groupedCounts;
  }

  private async loadConversionRows(
    organizationId: string,
    dimension: ConversionReportDimension
  ) {
    if (dimension === 'event_type') {
      const result = await this.database.query<{
        received_at: string | Date | null;
        finalized_at: string | Date | null;
        status: 'received' | 'finalized' | 'rejected';
        event_type: string;
      }>(
        `SELECT conversions.received_at,
            conversions.finalized_at,
            conversions.status,
            conversions.event_type
         FROM conversions
         WHERE conversions.organization_id = $1`,
        [organizationId]
      );

      return result.rows;
    }

    const config = conversionDimensionConfig(dimension);
    const joins = config.conversionJoins.join('\n');
    const result = await this.database.query<{
      received_at: string | Date | null;
      finalized_at: string | Date | null;
      status: 'received' | 'finalized' | 'rejected';
      event_type: string;
      dimension_id: string | null;
      dimension_name: string | null;
    }>(
      `SELECT conversions.received_at,
          conversions.finalized_at,
          conversions.status,
          conversions.event_type,
          ${config.conversionIdExpression} AS dimension_id,
          ${config.conversionNameExpression} AS dimension_name
       FROM conversions
       ${joins}
       WHERE conversions.organization_id = $1`,
      [organizationId]
    );

    return result.rows;
  }

  private async loadFinancialConversionRows(
    organizationId: string,
    dimension: FinancialReportDimension
  ) {
    if (dimension === 'event_type') {
      const result = await this.database.query<{
        finalized_at: string | Date | null;
        event_type: string;
        advertiser_payout: string | number;
        publisher_payout: string | number;
        payout_id: string | null;
      }>(
        `SELECT conversions.finalized_at,
            conversions.event_type,
            conversions.advertiser_payout,
            conversions.publisher_payout,
            payouts.id AS payout_id
         FROM conversions
         LEFT JOIN payouts ON payouts.conversion_id = conversions.id
         WHERE conversions.organization_id = $1
           AND conversions.status = 'finalized' AND conversions.approval_status='approved'
           AND conversions.finalized_at IS NOT NULL`,
        [organizationId]
      );

      return result.rows;
    }

    const config = financialDimensionConfig(dimension);
    const joins = config.conversionJoins.join('\n');
    const result = await this.database.query<{
      finalized_at: string | Date | null;
      event_type: string;
      advertiser_payout: string | number;
      publisher_payout: string | number;
      payout_id: string | null;
      dimension_id: string | null;
      dimension_name: string | null;
    }>(
      `SELECT conversions.finalized_at,
          conversions.event_type,
          conversions.advertiser_payout,
          conversions.publisher_payout,
          payouts.id AS payout_id,
          ${config.conversionIdExpression} AS dimension_id,
          ${config.conversionNameExpression} AS dimension_name
       FROM conversions
       ${joins}
       LEFT JOIN payouts ON payouts.conversion_id = conversions.id
       WHERE conversions.organization_id = $1
         AND conversions.status = 'finalized' AND conversions.approval_status='approved'
         AND conversions.finalized_at IS NOT NULL`,
      [organizationId]
    );

    return result.rows;
  }

  private async loadAdjustmentSumsByPayoutId(organizationId: string) {
    const result = await this.database.query<{
      payout_id: string;
      adjustment_type: 'positive' | 'negative';
      adjustment_amount: string | number;
    }>(
      `SELECT payout_adjustments.payout_id,
          payout_adjustments.adjustment_type,
          payout_adjustments.adjustment_amount
       FROM payout_adjustments
       WHERE payout_adjustments.organization_id = $1`,
      [organizationId]
    );

    const totals = new Map<
      string,
      {
        positiveAdjustmentCents: number;
        negativeAdjustmentCents: number;
      }
    >();

    for (const row of result.rows) {
      const existing = totals.get(row.payout_id) ?? {
        positiveAdjustmentCents: 0,
        negativeAdjustmentCents: 0
      };
      const amount = moneyToCents(row.adjustment_amount);

      if (row.adjustment_type === 'positive') {
        existing.positiveAdjustmentCents += amount;
      } else {
        existing.negativeAdjustmentCents += amount;
      }

      totals.set(row.payout_id, existing);
    }

    return totals;
  }
}

function ensureGroupedConversionRow(
  groupedRows: Map<string, AggregatedConversionRow>,
  bucketStart: string,
  dimensionValue: DimensionValue,
  clickCount: number
) {
  const groupKey = groupKeyFor(bucketStart, dimensionValue.id, dimensionValue.name);
  const existing = groupedRows.get(groupKey);

  if (existing) {
    if (existing.clickCount === 0 && clickCount > 0) {
      existing.clickCount = clickCount;
    }

    return existing;
  }

  const created: AggregatedConversionRow = {
    bucketStart,
    dimensionId: dimensionValue.id,
    dimensionName: dimensionValue.name,
    clickCount,
    receivedConversionCount: 0,
    finalizedConversionCount: 0,
    rejectedConversionCount: 0
  };

  groupedRows.set(groupKey, created);
  return created;
}

function ensureGroupedFinancialRow(
  groupedRows: Map<string, AggregatedFinancialRow>,
  bucketStart: string,
  dimensionValue: DimensionValue,
  clickCount: number
) {
  const groupKey = groupKeyFor(bucketStart, dimensionValue.id, dimensionValue.name);
  const existing = groupedRows.get(groupKey);

  if (existing) {
    if (existing.clickCount === 0 && clickCount > 0) {
      existing.clickCount = clickCount;
    }

    return existing;
  }

  const created: AggregatedFinancialRow = {
    bucketStart,
    dimensionId: dimensionValue.id,
    dimensionName: dimensionValue.name,
    clickCount,
    advertiserPayoutCents: 0,
    originalPublisherPayoutCents: 0,
    positiveAdjustmentCents: 0,
    negativeAdjustmentCents: 0
  };

  groupedRows.set(groupKey, created);
  return created;
}

function conversionDimensionValue(
  row: {
    event_type: string;
    dimension_id?: string | null;
    dimension_name?: string | null;
  },
  dimension: ConversionReportDimension
): DimensionValue {
  if (dimension === 'event_type') {
    return {
      id: row.event_type,
      name: row.event_type
    };
  }

  if (dimension === 'none') {
    return {
      id: null,
      name: null
    };
  }

  return {
    id: row.dimension_id ?? null,
    name: row.dimension_name ?? null
  };
}

function financialDimensionValue(
  row: {
    event_type: string;
    dimension_id?: string | null;
    dimension_name?: string | null;
  },
  dimension: FinancialReportDimension
): DimensionValue {
  if (dimension === 'event_type') {
    return {
      id: row.event_type,
      name: row.event_type
    };
  }

  if (dimension === 'none') {
    return {
      id: null,
      name: null
    };
  }

  return {
    id: row.dimension_id ?? null,
    name: row.dimension_name ?? null
  };
}

function clickCountFor(
  clickCounts: Map<string, number>,
  dimension: ConversionReportDimension | FinancialReportDimension,
  bucketStart: string,
  dimensionId: string | null,
  dimensionName: string | null
) {
  const key =
    dimension === 'event_type'
      ? groupKeyFor(bucketStart, null, null)
      : groupKeyFor(bucketStart, dimensionId, dimensionName);

  return clickCounts.get(key) ?? 0;
}

function groupKeyFor(
  bucketStart: string,
  dimensionId: string | null,
  dimensionName: string | null
) {
  return `${bucketStart}::${dimensionId ?? ''}::${dimensionName ?? ''}`;
}

function parseGroupKey(groupKey: string) {
  const [bucketStart, dimensionId, dimensionName] = groupKey.split('::');
  return {
    bucketStart,
    dimensionId: dimensionId || null,
    dimensionName: dimensionName || null
  };
}

function compareBucketedRows(
  left: {
    bucket_start: string | Date;
    dimension_id: string | null;
    dimension_name: string | null;
  },
  right: {
    bucket_start: string | Date;
    dimension_id: string | null;
    dimension_name: string | null;
  }
) {
  const leftBucket = String(left.bucket_start);
  const rightBucket = String(right.bucket_start);

  if (leftBucket !== rightBucket) {
    return leftBucket.localeCompare(rightBucket);
  }

  const leftName = left.dimension_name ?? '';
  const rightName = right.dimension_name ?? '';

  if (leftName !== rightName) {
    return leftName.localeCompare(rightName);
  }

  return (left.dimension_id ?? '').localeCompare(right.dimension_id ?? '');
}

function incrementBatchMetric(
  groupedRows: Map<
    string,
    {
      approvedBatchCount: number;
      exportedBatchCount: number;
      reconciledBatchCount: number;
    }
  >,
  bucketStart: string,
  metric:
    | 'approvedBatchCount'
    | 'exportedBatchCount'
    | 'reconciledBatchCount'
) {
  const existing = groupedRows.get(bucketStart) ?? {
    approvedBatchCount: 0,
    exportedBatchCount: 0,
    reconciledBatchCount: 0
  };

  existing[metric] += 1;
  groupedRows.set(bucketStart, existing);
}

function bucketStartFor(value: string | Date, bucket: ReportBucket) {
  const date = value instanceof Date ? value : new Date(value);

  if (bucket === 'month') {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)).toISOString();
  }

  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())).toISOString();
}

function trafficDimensionConfig(dimension: TrafficReportDimension) {
  if (dimension === 'publisher') {
    return {
      joins: ['INNER JOIN publishers ON publishers.id = clicks.publisher_id'],
      idExpression: 'clicks.publisher_id',
      nameExpression: 'publishers.name'
    };
  }

  if (dimension === 'advertiser') {
    return {
      joins: ['INNER JOIN advertisers ON advertisers.id = clicks.advertiser_id'],
      idExpression: 'clicks.advertiser_id',
      nameExpression: 'advertisers.name'
    };
  }

  if (dimension === 'offer') {
    return {
      joins: ['INNER JOIN offers ON offers.id = clicks.offer_id'],
      idExpression: 'clicks.offer_id',
      nameExpression: 'offers.name'
    };
  }

  return {
    joins: [],
    idExpression: 'NULL::text',
    nameExpression: 'NULL::text'
  };
}

function conversionDimensionConfig(dimension: Exclude<ConversionReportDimension, 'event_type'>) {
  if (dimension === 'publisher') {
    return {
      clickJoins: ['INNER JOIN publishers ON publishers.id = clicks.publisher_id'],
      conversionJoins: ['LEFT JOIN publishers ON publishers.id = conversions.publisher_id'],
      clickIdExpression: 'clicks.publisher_id',
      clickNameExpression: 'publishers.name',
      conversionIdExpression: 'conversions.publisher_id',
      conversionNameExpression: 'publishers.name'
    };
  }

  if (dimension === 'advertiser') {
    return {
      clickJoins: ['INNER JOIN advertisers ON advertisers.id = clicks.advertiser_id'],
      conversionJoins: ['INNER JOIN advertisers ON advertisers.id = conversions.advertiser_id'],
      clickIdExpression: 'clicks.advertiser_id',
      clickNameExpression: 'advertisers.name',
      conversionIdExpression: 'conversions.advertiser_id',
      conversionNameExpression: 'advertisers.name'
    };
  }

  if (dimension === 'offer') {
    return {
      clickJoins: ['INNER JOIN offers ON offers.id = clicks.offer_id'],
      conversionJoins: ['LEFT JOIN offers ON offers.id = conversions.offer_id'],
      clickIdExpression: 'clicks.offer_id',
      clickNameExpression: 'offers.name',
      conversionIdExpression: 'conversions.offer_id',
      conversionNameExpression: 'offers.name'
    };
  }

  return {
    clickJoins: [],
    conversionJoins: [],
    clickIdExpression: 'NULL::text',
    clickNameExpression: 'NULL::text',
    conversionIdExpression: 'NULL::text',
    conversionNameExpression: 'NULL::text'
  };
}

function financialDimensionConfig(dimension: Exclude<FinancialReportDimension, 'event_type'>) {
  return conversionDimensionConfig(dimension);
}

function moneyToCents(value: string | number) {
  const normalized = String(value).trim();
  const sign = normalized.startsWith('-') ? -1 : 1;
  const absolute = sign === -1 ? normalized.slice(1) : normalized;
  const [wholePart, decimalPart = ''] = absolute.split('.');
  const whole = Number.parseInt(wholePart || '0', 10);
  const decimals = Number.parseInt(decimalPart.padEnd(2, '0').slice(0, 2) || '0', 10);
  return sign * (whole * 100 + decimals);
}

function centsToMoney(cents: number) {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  const whole = Math.floor(absolute / 100);
  const decimals = String(absolute % 100).padStart(2, '0');
  return `${sign}${whole}.${decimals}`;
}

function isTimestampInRange(value: string | Date | null, range: ReportDateRange) {
  if (!value) {
    return false;
  }

  const timestamp = value instanceof Date ? value : new Date(value);
  const start = range.start_date ? new Date(`${range.start_date}T00:00:00.000Z`) : null;
  const end = range.end_date ? new Date(`${range.end_date}T23:59:59.999Z`) : null;

  if (start && timestamp < start) {
    return false;
  }

  if (end && timestamp > end) {
    return false;
  }

  return true;
}

function timestampMatchesAnyRange(
  values: Array<string | Date | null>,
  range: ReportDateRange
) {
  return values.some((value) => isTimestampInRange(value, range));
}
