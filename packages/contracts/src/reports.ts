import type { PayoutBatchStatus } from './payouts.js';

export type ReportBucket = 'day' | 'month';
export type ReportFormat = 'json' | 'csv';
export type ReportSortDirection = 'asc' | 'desc';

export type TrafficReportDimension = 'none' | 'publisher' | 'advertiser' | 'offer';
export type ConversionReportDimension =
  | 'none'
  | 'publisher'
  | 'advertiser'
  | 'offer'
  | 'event_type';
export type FinancialReportDimension =
  | 'none'
  | 'publisher'
  | 'advertiser'
  | 'offer'
  | 'event_type';
export type PayoutBatchReportDimension = 'none' | 'batch';
export type TrafficReportSortBy =
  | 'bucket_start'
  | 'dimension_name'
  | 'click_count'
  | 'unique_click_count';
export type ConversionReportSortBy =
  | 'bucket_start'
  | 'dimension_name'
  | 'click_count'
  | 'received_conversion_count'
  | 'finalized_conversion_count'
  | 'rejected_conversion_count'
  | 'event_conversion_rate';
export type FinancialReportSortBy =
  | 'bucket_start'
  | 'dimension_name'
  | 'click_count'
  | 'advertiser_payout_total'
  | 'original_publisher_payout_total'
  | 'positive_adjustment_total'
  | 'negative_adjustment_total'
  | 'effective_publisher_payout_total'
  | 'earnings_per_click'
  | 'effective_earnings_per_click';
export type PayoutBatchReportSortBy =
  | 'bucket_start'
  | 'batch_id'
  | 'batch_status'
  | 'approved_at'
  | 'exported_at'
  | 'reconciled_at'
  | 'approved_batch_count'
  | 'exported_batch_count'
  | 'reconciled_batch_count';

export type ReportFilters = {
  start_date: string | null;
  end_date: string | null;
};

export type ReportPagination = {
  page: number;
  page_size: number;
  total_rows: number;
  total_pages: number;
};

export type ReportSorting<TSortBy extends string> = {
  sort_by: TSortBy;
  sort_direction: ReportSortDirection;
};

export type TrafficReportRow = {
  bucket_start: string;
  dimension_id: string | null;
  dimension_name: string | null;
  click_count: number;
  unique_click_count: number;
};

export type ConversionReportRow = {
  bucket_start: string;
  dimension_id: string | null;
  dimension_name: string | null;
  click_count: number;
  received_conversion_count: number;
  finalized_conversion_count: number;
  rejected_conversion_count: number;
  event_conversion_rate: string;
};

export type FinancialReportRow = {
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

export type PayoutBatchReportRow = {
  bucket_start: string | null;
  batch_id: string | null;
  batch_status: PayoutBatchStatus | null;
  approved_at: string | null;
  exported_at: string | null;
  reconciled_at: string | null;
  approved_batch_count: number;
  exported_batch_count: number;
  reconciled_batch_count: number;
};

export type TrafficReport = {
  bucket: ReportBucket;
  dimension: TrafficReportDimension;
  filters: ReportFilters;
  sorting: ReportSorting<TrafficReportSortBy>;
  pagination: ReportPagination;
  rows: TrafficReportRow[];
};

export type ConversionReport = {
  bucket: ReportBucket;
  dimension: ConversionReportDimension;
  filters: ReportFilters;
  sorting: ReportSorting<ConversionReportSortBy>;
  pagination: ReportPagination;
  rows: ConversionReportRow[];
};

export type FinancialReport = {
  bucket: ReportBucket;
  dimension: FinancialReportDimension;
  filters: ReportFilters;
  sorting: ReportSorting<FinancialReportSortBy>;
  pagination: ReportPagination;
  rows: FinancialReportRow[];
};

export type PayoutBatchReport = {
  bucket: ReportBucket;
  dimension: PayoutBatchReportDimension;
  filters: ReportFilters;
  sorting: ReportSorting<PayoutBatchReportSortBy>;
  pagination: ReportPagination;
  rows: PayoutBatchReportRow[];
};

export type TrafficReportResponse = {
  report: TrafficReport;
};

export type ConversionReportResponse = {
  report: ConversionReport;
};

export type FinancialReportResponse = {
  report: FinancialReport;
};

export type PayoutBatchReportResponse = {
  report: PayoutBatchReport;
};

export type TrafficReportQuery = {
  start_date?: string;
  end_date?: string;
  bucket?: ReportBucket;
  dimension?: TrafficReportDimension;
  sort_by?: TrafficReportSortBy;
  sort_direction?: ReportSortDirection;
  page?: number;
  page_size?: number;
  format?: ReportFormat;
};

export type ConversionReportQuery = {
  start_date?: string;
  end_date?: string;
  bucket?: ReportBucket;
  dimension?: ConversionReportDimension;
  sort_by?: ConversionReportSortBy;
  sort_direction?: ReportSortDirection;
  page?: number;
  page_size?: number;
  format?: ReportFormat;
};

export type FinancialReportQuery = {
  start_date?: string;
  end_date?: string;
  bucket?: ReportBucket;
  dimension?: FinancialReportDimension;
  sort_by?: FinancialReportSortBy;
  sort_direction?: ReportSortDirection;
  page?: number;
  page_size?: number;
  format?: ReportFormat;
};

export type PayoutBatchReportQuery = {
  start_date?: string;
  end_date?: string;
  bucket?: ReportBucket;
  dimension?: PayoutBatchReportDimension;
  sort_by?: PayoutBatchReportSortBy;
  sort_direction?: ReportSortDirection;
  page?: number;
  page_size?: number;
  format?: ReportFormat;
};
