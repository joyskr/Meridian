import type { PayoutBatchStatus } from '../payouts/payout-types.js';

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
export type ReportDateRange = {
  start_date?: string;
  end_date?: string;
};

export type TrafficReportRowRecord = {
  bucket_start: Date | string;
  dimension_id: string | null;
  dimension_name: string | null;
  click_count: number;
  unique_click_count: number;
};

export type ConversionReportRowRecord = {
  bucket_start: Date | string;
  dimension_id: string | null;
  dimension_name: string | null;
  click_count: number;
  received_conversion_count: number;
  finalized_conversion_count: number;
  rejected_conversion_count: number;
};

export type FinancialReportRowRecord = {
  bucket_start: Date | string;
  dimension_id: string | null;
  dimension_name: string | null;
  click_count: number;
  advertiser_payout_total: string;
  original_publisher_payout_total: string;
  positive_adjustment_total: string;
  negative_adjustment_total: string;
};

export type PayoutBatchReportRowRecord = {
  bucket_start: Date | string | null;
  batch_id: string | null;
  batch_status: PayoutBatchStatus | null;
  approved_at: Date | string | null;
  exported_at: Date | string | null;
  reconciled_at: Date | string | null;
  approved_batch_count: number;
  exported_batch_count: number;
  reconciled_batch_count: number;
};
