import { AppError } from '../../platform/http/shared-error.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { ReportRepository } from './report-repository.js';
import type {
  ConversionReportDimension,
  ConversionReportSortBy,
  FinancialReportDimension,
  FinancialReportSortBy,
  PayoutBatchReportDimension,
  PayoutBatchReportSortBy,
  ReportBucket,
  ReportSortDirection,
  TrafficReportDimension,
  TrafficReportSortBy
} from './report-types.js';

type CommonReportInput = {
  start_date?: string;
  end_date?: string;
  sort_direction: ReportSortDirection;
  page: number;
  page_size: number;
  paginate?: boolean;
};

type TrafficReportRow = {
  bucket_start: string;
  dimension_id: string | null;
  dimension_name: string | null;
  click_count: number;
  unique_click_count: number;
};

type ConversionReportRow = {
  bucket_start: string;
  dimension_id: string | null;
  dimension_name: string | null;
  click_count: number;
  received_conversion_count: number;
  finalized_conversion_count: number;
  rejected_conversion_count: number;
  event_conversion_rate: string;
};

type FinancialReportRow = {
  bucket_start: string;
  dimension_id: string | null;
  dimension_name: string | null;
  click_count: number;
  advertiser_payout_total: string;
  original_publisher_payout_total: string;
  positive_adjustment_total: string;
  negative_adjustment_total: string;
  effective_publisher_payout_total: string;
  earnings_per_click: string;
  effective_earnings_per_click: string;
};

type PayoutBatchReportRow = {
  bucket_start: string | null;
  batch_id: string | null;
  batch_status: string | null;
  approved_at: string | null;
  exported_at: string | null;
  reconciled_at: string | null;
  approved_batch_count: number;
  exported_batch_count: number;
  reconciled_batch_count: number;
};

export class ReportService {
  constructor(private readonly repository: ReportRepository) {}

  async getTrafficReport(
    actor: OrganizationActor,
    input: CommonReportInput & {
      bucket: ReportBucket;
      dimension: TrafficReportDimension;
      sort_by: TrafficReportSortBy;
    }
  ) {
    ensureReportReadAllowed(actor);

    const rows = await this.repository.listTrafficReportRows(actor.organizationId, input);
    const formattedRows = rows.map<TrafficReportRow>((row) => ({
      bucket_start: formatTimestamp(row.bucket_start),
      dimension_id: row.dimension_id,
      dimension_name: row.dimension_name,
      click_count: row.click_count,
      unique_click_count: row.unique_click_count
    }));
    const reportPage = buildReportPage(formattedRows, input, {
      bucket_start: (row) => row.bucket_start,
      dimension_name: (row) => row.dimension_name ?? '',
      click_count: (row) => row.click_count,
      unique_click_count: (row) => row.unique_click_count
    });

    return {
      report: {
        bucket: input.bucket,
        dimension: input.dimension,
        filters: {
          start_date: input.start_date ?? null,
          end_date: input.end_date ?? null
        },
        sorting: {
          sort_by: input.sort_by,
          sort_direction: input.sort_direction
        },
        pagination: reportPage.pagination,
        rows: reportPage.rows
      }
    };
  }

  async getConversionReport(
    actor: OrganizationActor,
    input: CommonReportInput & {
      bucket: ReportBucket;
      dimension: ConversionReportDimension;
      sort_by: ConversionReportSortBy;
    }
  ) {
    ensureReportReadAllowed(actor);

    const rows = await this.repository.listConversionReportRows(actor.organizationId, input);
    const formattedRows = rows.map<ConversionReportRow>((row) => ({
      bucket_start: formatTimestamp(row.bucket_start),
      dimension_id: row.dimension_id,
      dimension_name: row.dimension_name,
      click_count: row.click_count,
      received_conversion_count: row.received_conversion_count,
      finalized_conversion_count: row.finalized_conversion_count,
      rejected_conversion_count: row.rejected_conversion_count,
      event_conversion_rate: divideToRateString(row.finalized_conversion_count, row.click_count)
    }));
    const reportPage = buildReportPage(formattedRows, input, {
      bucket_start: (row) => row.bucket_start,
      dimension_name: (row) => row.dimension_name ?? '',
      click_count: (row) => row.click_count,
      received_conversion_count: (row) => row.received_conversion_count,
      finalized_conversion_count: (row) => row.finalized_conversion_count,
      rejected_conversion_count: (row) => row.rejected_conversion_count,
      event_conversion_rate: (row) => Number.parseFloat(row.event_conversion_rate)
    });

    return {
      report: {
        bucket: input.bucket,
        dimension: input.dimension,
        filters: {
          start_date: input.start_date ?? null,
          end_date: input.end_date ?? null
        },
        sorting: {
          sort_by: input.sort_by,
          sort_direction: input.sort_direction
        },
        pagination: reportPage.pagination,
        rows: reportPage.rows
      }
    };
  }

  async getFinancialReport(
    actor: OrganizationActor,
    input: CommonReportInput & {
      bucket: ReportBucket;
      dimension: FinancialReportDimension;
      sort_by: FinancialReportSortBy;
    }
  ) {
    ensureReportReadAllowed(actor);

    const rows = await this.repository.listFinancialReportRows(actor.organizationId, input);
    const formattedRows = rows.map<FinancialReportRow>((row) => {
      const effectivePublisherPayoutTotal = centsToMoney(
        moneyToCents(row.original_publisher_payout_total) +
          moneyToCents(row.positive_adjustment_total) -
          moneyToCents(row.negative_adjustment_total)
      );

      return {
        bucket_start: formatTimestamp(row.bucket_start),
        dimension_id: row.dimension_id,
        dimension_name: row.dimension_name,
        click_count: row.click_count,
        advertiser_payout_total: normalizeMoney(row.advertiser_payout_total),
        original_publisher_payout_total: normalizeMoney(row.original_publisher_payout_total),
        positive_adjustment_total: normalizeMoney(row.positive_adjustment_total),
        negative_adjustment_total: normalizeMoney(row.negative_adjustment_total),
        effective_publisher_payout_total: normalizeMoney(effectivePublisherPayoutTotal),
        earnings_per_click: divideMoneyToRateString(
          row.original_publisher_payout_total,
          row.click_count
        ),
        effective_earnings_per_click: divideMoneyToRateString(
          effectivePublisherPayoutTotal,
          row.click_count
        )
      };
    });
    const reportPage = buildReportPage(formattedRows, input, {
      bucket_start: (row) => row.bucket_start,
      dimension_name: (row) => row.dimension_name ?? '',
      click_count: (row) => row.click_count,
      advertiser_payout_total: (row) => moneyToCents(row.advertiser_payout_total),
      original_publisher_payout_total: (row) => moneyToCents(row.original_publisher_payout_total),
      positive_adjustment_total: (row) => moneyToCents(row.positive_adjustment_total),
      negative_adjustment_total: (row) => moneyToCents(row.negative_adjustment_total),
      effective_publisher_payout_total: (row) => moneyToCents(row.effective_publisher_payout_total),
      earnings_per_click: (row) => Number.parseFloat(row.earnings_per_click),
      effective_earnings_per_click: (row) => Number.parseFloat(row.effective_earnings_per_click)
    });

    return {
      report: {
        bucket: input.bucket,
        dimension: input.dimension,
        filters: {
          start_date: input.start_date ?? null,
          end_date: input.end_date ?? null
        },
        sorting: {
          sort_by: input.sort_by,
          sort_direction: input.sort_direction
        },
        pagination: reportPage.pagination,
        rows: reportPage.rows
      }
    };
  }

  async getPayoutBatchReport(
    actor: OrganizationActor,
    input: CommonReportInput & {
      bucket: ReportBucket;
      dimension: PayoutBatchReportDimension;
      sort_by: PayoutBatchReportSortBy;
    }
  ) {
    ensureReportReadAllowed(actor);

    const rows = await this.repository.listPayoutBatchReportRows(actor.organizationId, input);
    const formattedRows = rows.map<PayoutBatchReportRow>((row) => ({
      bucket_start: row.bucket_start ? formatTimestamp(row.bucket_start) : null,
      batch_id: row.batch_id,
      batch_status: row.batch_status,
      approved_at: row.approved_at ? formatTimestamp(row.approved_at) : null,
      exported_at: row.exported_at ? formatTimestamp(row.exported_at) : null,
      reconciled_at: row.reconciled_at ? formatTimestamp(row.reconciled_at) : null,
      approved_batch_count: row.approved_batch_count,
      exported_batch_count: row.exported_batch_count,
      reconciled_batch_count: row.reconciled_batch_count
    }));
    const reportPage = buildReportPage(formattedRows, input, {
      bucket_start: (row) => row.bucket_start ?? '',
      batch_id: (row) => row.batch_id ?? '',
      batch_status: (row) => row.batch_status ?? '',
      approved_at: (row) => row.approved_at ?? '',
      exported_at: (row) => row.exported_at ?? '',
      reconciled_at: (row) => row.reconciled_at ?? '',
      approved_batch_count: (row) => row.approved_batch_count,
      exported_batch_count: (row) => row.exported_batch_count,
      reconciled_batch_count: (row) => row.reconciled_batch_count
    });

    return {
      report: {
        bucket: input.bucket,
        dimension: input.dimension,
        filters: {
          start_date: input.start_date ?? null,
          end_date: input.end_date ?? null
        },
        sorting: {
          sort_by: input.sort_by,
          sort_direction: input.sort_direction
        },
        pagination: reportPage.pagination,
        rows: reportPage.rows
      }
    };
  }
}

function ensureReportReadAllowed(actor: OrganizationActor) {
  if (
    actor.membership.role === 'owner' ||
    actor.membership.role === 'admin' ||
    actor.membership.role === 'manager' ||
    actor.membership.role === 'analyst'
  ) {
    return;
  }

  throw new AppError(
    'report_read_forbidden',
    'authorization',
    'Current membership cannot read reports',
    403
  );
}

function buildReportPage<
  TRow,
  TSortBy extends string
>(
  rows: TRow[],
  input: CommonReportInput & { sort_by: TSortBy },
  accessors: Record<TSortBy, (row: TRow) => string | number>
) {
  const sortedRows = [...rows].sort((left, right) =>
    compareReportRows(left, right, input.sort_by, input.sort_direction, accessors)
  );
  const totalRows = sortedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / input.page_size));
  const currentPage = input.paginate === false ? 1 : Math.min(input.page, totalPages);
  const pageSize = input.paginate === false ? totalRows || input.page_size : input.page_size;
  const pageRows =
    input.paginate === false
      ? sortedRows
      : sortedRows.slice((currentPage - 1) * input.page_size, currentPage * input.page_size);

  return {
    rows: pageRows,
    pagination: {
      page: currentPage,
      page_size: pageSize,
      total_rows: totalRows,
      total_pages: totalPages
    }
  };
}

function compareReportRows<
  TRow,
  TSortBy extends string
>(
  left: TRow,
  right: TRow,
  sortBy: TSortBy,
  sortDirection: ReportSortDirection,
  accessors: Record<TSortBy, (row: TRow) => string | number>
) {
  const leftValue = accessors[sortBy](left);
  const rightValue = accessors[sortBy](right);
  const baseComparison =
    typeof leftValue === 'number' && typeof rightValue === 'number'
      ? leftValue - rightValue
      : String(leftValue).localeCompare(String(rightValue));

  if (baseComparison === 0) {
    return 0;
  }

  return sortDirection === 'asc' ? baseComparison : -baseComparison;
}

function divideToRateString(numerator: number, denominator: number) {
  if (denominator <= 0) {
    return '0.0000';
  }

  return (numerator / denominator).toFixed(4);
}

function divideMoneyToRateString(amount: string, denominator: number) {
  if (denominator <= 0) {
    return '0.0000';
  }

  return (moneyToCents(amount) / denominator / 100).toFixed(4);
}

function normalizeMoney(value: string | number) {
  return centsToMoney(moneyToCents(value));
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

function formatTimestamp(value: Date | string) {
  return value instanceof Date ? value.toISOString() : value;
}
