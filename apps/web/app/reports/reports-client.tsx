'use client';

import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react';
import type {
  ConversionReportResponse,
  ConversionReportSortBy,
  CurrentOrganizationResponse,
  FinancialReportResponse,
  FinancialReportSortBy,
  PayoutBatchReportResponse,
  PayoutBatchReportSortBy,
  ReportBucket,
  ReportSortDirection,
  TrafficReportResponse,
  TrafficReportSortBy
} from '@meridian/contracts';
import { apiFetch, getApiBaseUrl, getErrorMessage } from '../../lib/api';

type SessionResponse = {
  user: {
    email: string;
  };
};

type PageSize = 2 | 10 | 25 | 50;

type GlobalFilters = {
  startDate: string;
  endDate: string;
};

type TrafficControls = {
  bucket: ReportBucket;
  dimension: 'publisher' | 'advertiser' | 'offer';
  sortBy: TrafficReportSortBy;
  sortDirection: ReportSortDirection;
  page: number;
  pageSize: PageSize;
};

type ConversionControls = {
  bucket: ReportBucket;
  dimension: 'publisher' | 'advertiser' | 'offer' | 'event_type';
  sortBy: ConversionReportSortBy;
  sortDirection: ReportSortDirection;
  page: number;
  pageSize: PageSize;
};

type FinancialControls = {
  bucket: ReportBucket;
  dimension: 'publisher' | 'advertiser' | 'offer' | 'event_type';
  sortBy: FinancialReportSortBy;
  sortDirection: ReportSortDirection;
  page: number;
  pageSize: PageSize;
};

type BatchControls = {
  bucket: ReportBucket;
  dimension: 'batch';
  sortBy: PayoutBatchReportSortBy;
  sortDirection: ReportSortDirection;
  page: number;
  pageSize: PageSize;
};

type TableColumn<TSortBy extends string> = {
  key: TSortBy;
  label: string;
};

const BUCKET_OPTIONS: ReportBucket[] = ['day', 'month'];
const PAGE_SIZE_OPTIONS: PageSize[] = [2, 10, 25, 50];
const TRAFFIC_DIMENSIONS: TrafficControls['dimension'][] = ['publisher', 'advertiser', 'offer'];
const CONVERSION_DIMENSIONS: ConversionControls['dimension'][] = [
  'publisher',
  'advertiser',
  'offer',
  'event_type'
];
const FINANCIAL_DIMENSIONS: FinancialControls['dimension'][] = [
  'publisher',
  'advertiser',
  'offer',
  'event_type'
];
const BATCH_DIMENSIONS: BatchControls['dimension'][] = ['batch'];
const TRAFFIC_COLUMNS: TableColumn<TrafficReportSortBy>[] = [
  { key: 'bucket_start', label: 'Bucket' },
  { key: 'dimension_name', label: 'Dimension' },
  { key: 'click_count', label: 'Clicks' },
  { key: 'unique_click_count', label: 'Unique clicks' }
];
const CONVERSION_COLUMNS: TableColumn<ConversionReportSortBy>[] = [
  { key: 'bucket_start', label: 'Bucket' },
  { key: 'dimension_name', label: 'Dimension' },
  { key: 'click_count', label: 'Clicks' },
  { key: 'received_conversion_count', label: 'Received' },
  { key: 'finalized_conversion_count', label: 'Finalized' },
  { key: 'rejected_conversion_count', label: 'Rejected' },
  { key: 'event_conversion_rate', label: 'Event conversion rate' }
];
const FINANCIAL_COLUMNS: TableColumn<FinancialReportSortBy>[] = [
  { key: 'bucket_start', label: 'Bucket' },
  { key: 'dimension_name', label: 'Dimension' },
  { key: 'advertiser_payout_total', label: 'Advertiser payout' },
  { key: 'original_publisher_payout_total', label: 'Original publisher payout' },
  { key: 'positive_adjustment_total', label: 'Positive adjustments' },
  { key: 'negative_adjustment_total', label: 'Negative adjustments' },
  { key: 'effective_publisher_payout_total', label: 'Effective publisher payout' },
  { key: 'earnings_per_click', label: 'Earnings per click' },
  { key: 'effective_earnings_per_click', label: 'Effective earnings per click' }
];
const BATCH_COLUMNS: TableColumn<PayoutBatchReportSortBy>[] = [
  { key: 'batch_id', label: 'Batch' },
  { key: 'batch_status', label: 'Status' },
  { key: 'approved_at', label: 'Approved' },
  { key: 'exported_at', label: 'Exported' },
  { key: 'reconciled_at', label: 'Reconciled' },
  { key: 'approved_batch_count', label: 'Approved count' },
  { key: 'exported_batch_count', label: 'Exported count' },
  { key: 'reconciled_batch_count', label: 'Reconciled count' }
];

const DEFAULT_GLOBAL_FILTERS: GlobalFilters = {
  startDate: '',
  endDate: ''
};

const DEFAULT_TRAFFIC_CONTROLS: TrafficControls = {
  bucket: 'day',
  dimension: 'publisher',
  sortBy: 'bucket_start',
  sortDirection: 'asc',
  page: 1,
  pageSize: 10
};

const DEFAULT_CONVERSION_CONTROLS: ConversionControls = {
  bucket: 'day',
  dimension: 'event_type',
  sortBy: 'bucket_start',
  sortDirection: 'asc',
  page: 1,
  pageSize: 10
};

const DEFAULT_FINANCIAL_CONTROLS: FinancialControls = {
  bucket: 'day',
  dimension: 'advertiser',
  sortBy: 'bucket_start',
  sortDirection: 'asc',
  page: 1,
  pageSize: 10
};

const DEFAULT_BATCH_CONTROLS: BatchControls = {
  bucket: 'day',
  dimension: 'batch',
  sortBy: 'approved_at',
  sortDirection: 'asc',
  page: 1,
  pageSize: 10
};

export function ReportsClient() {
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [currentOrganization, setCurrentOrganization] = useState<CurrentOrganizationResponse | null>(null);
  const [filters, setFilters] = useState<GlobalFilters>(DEFAULT_GLOBAL_FILTERS);
  const [trafficControls, setTrafficControls] = useState<TrafficControls>(DEFAULT_TRAFFIC_CONTROLS);
  const [conversionControls, setConversionControls] =
    useState<ConversionControls>(DEFAULT_CONVERSION_CONTROLS);
  const [financialControls, setFinancialControls] =
    useState<FinancialControls>(DEFAULT_FINANCIAL_CONTROLS);
  const [batchControls, setBatchControls] = useState<BatchControls>(DEFAULT_BATCH_CONTROLS);
  const [trafficReport, setTrafficReport] = useState<TrafficReportResponse | null>(null);
  const [conversionReport, setConversionReport] = useState<ConversionReportResponse | null>(null);
  const [financialReport, setFinancialReport] = useState<FinancialReportResponse | null>(null);
  const [payoutBatchReport, setPayoutBatchReport] = useState<PayoutBatchReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadReportsState();
  }, []);

  async function loadReportsState() {
    setLoading(true);
    setError(null);

    try {
      const [sessionResponse, currentResponse] = await Promise.all([
        apiFetch<SessionResponse>('/auth/session'),
        apiFetch<CurrentOrganizationResponse>('/organizations/current')
      ]);

      setSessionEmail(sessionResponse.user.email);
      setCurrentOrganization(currentResponse);

      if (!currentResponse.organization) {
        setTrafficReport(null);
        setConversionReport(null);
        setFinancialReport(null);
        setPayoutBatchReport(null);
        return;
      }

      await reloadAllReports(
        DEFAULT_GLOBAL_FILTERS,
        DEFAULT_TRAFFIC_CONTROLS,
        DEFAULT_CONVERSION_CONTROLS,
        DEFAULT_FINANCIAL_CONTROLS,
        DEFAULT_BATCH_CONTROLS
      );
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function reloadAllReports(
    nextFilters: GlobalFilters,
    nextTrafficControls: TrafficControls,
    nextConversionControls: ConversionControls,
    nextFinancialControls: FinancialControls,
    nextBatchControls: BatchControls
  ) {
    setSubmitting(true);
    setError(null);

    try {
      const [traffic, conversions, financial, payoutBatches] = await Promise.all([
        fetchTrafficReport(nextTrafficControls, nextFilters),
        fetchConversionReport(nextConversionControls, nextFilters),
        fetchFinancialReport(nextFinancialControls, nextFilters),
        fetchPayoutBatchReport(nextBatchControls, nextFilters)
      ]);

      setFilters(nextFilters);
      setTrafficControls(syncTrafficControls(nextTrafficControls, traffic));
      setConversionControls(syncConversionControls(nextConversionControls, conversions));
      setFinancialControls(syncFinancialControls(nextFinancialControls, financial));
      setBatchControls(syncBatchControls(nextBatchControls, payoutBatches));
      setTrafficReport(traffic);
      setConversionReport(conversions);
      setFinancialReport(financial);
      setPayoutBatchReport(payoutBatches);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function reloadTraffic(nextControls: TrafficControls) {
    setSubmitting(true);
    setError(null);

    try {
      const report = await fetchTrafficReport(nextControls, filters);
      setTrafficControls(syncTrafficControls(nextControls, report));
      setTrafficReport(report);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function reloadConversions(nextControls: ConversionControls) {
    setSubmitting(true);
    setError(null);

    try {
      const report = await fetchConversionReport(nextControls, filters);
      setConversionControls(syncConversionControls(nextControls, report));
      setConversionReport(report);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function reloadFinancial(nextControls: FinancialControls) {
    setSubmitting(true);
    setError(null);

    try {
      const report = await fetchFinancialReport(nextControls, filters);
      setFinancialControls(syncFinancialControls(nextControls, report));
      setFinancialReport(report);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function reloadPayoutBatches(nextControls: BatchControls) {
    setSubmitting(true);
    setError(null);

    try {
      const report = await fetchPayoutBatchReport(nextControls, filters);
      setBatchControls(syncBatchControls(nextControls, report));
      setPayoutBatchReport(report);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function fetchTrafficReport(nextControls: TrafficControls, activeFilters: GlobalFilters) {
    return apiFetch<TrafficReportResponse>(
      `/reports/traffic?${buildReportQueryString({
        startDate: activeFilters.startDate,
        endDate: activeFilters.endDate,
        bucket: nextControls.bucket,
        dimension: nextControls.dimension,
        sortBy: nextControls.sortBy,
        sortDirection: nextControls.sortDirection,
        page: nextControls.page,
        pageSize: nextControls.pageSize
      })}`
    );
  }

  async function fetchConversionReport(
    nextControls: ConversionControls,
    activeFilters: GlobalFilters
  ) {
    return apiFetch<ConversionReportResponse>(
      `/reports/conversions?${buildReportQueryString({
        startDate: activeFilters.startDate,
        endDate: activeFilters.endDate,
        bucket: nextControls.bucket,
        dimension: nextControls.dimension,
        sortBy: nextControls.sortBy,
        sortDirection: nextControls.sortDirection,
        page: nextControls.page,
        pageSize: nextControls.pageSize
      })}`
    );
  }

  async function fetchFinancialReport(
    nextControls: FinancialControls,
    activeFilters: GlobalFilters
  ) {
    return apiFetch<FinancialReportResponse>(
      `/reports/financial?${buildReportQueryString({
        startDate: activeFilters.startDate,
        endDate: activeFilters.endDate,
        bucket: nextControls.bucket,
        dimension: nextControls.dimension,
        sortBy: nextControls.sortBy,
        sortDirection: nextControls.sortDirection,
        page: nextControls.page,
        pageSize: nextControls.pageSize
      })}`
    );
  }

  async function fetchPayoutBatchReport(
    nextControls: BatchControls,
    activeFilters: GlobalFilters
  ) {
    return apiFetch<PayoutBatchReportResponse>(
      `/reports/payout-batches?${buildReportQueryString({
        startDate: activeFilters.startDate,
        endDate: activeFilters.endDate,
        bucket: nextControls.bucket,
        dimension: nextControls.dimension,
        sortBy: nextControls.sortBy,
        sortDirection: nextControls.sortDirection,
        page: nextControls.page,
        pageSize: nextControls.pageSize
      })}`
    );
  }

  async function downloadCsv(path: string, filename: string) {
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch(`${getApiBaseUrl()}${path}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(`CSV export failed with status ${response.status}`);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  const currentRole = currentOrganization?.membership?.role ?? null;

  return (
    <main className="page-shell">
      <section className="hero">
        <div className="hero__content">
          <p className="hero__eyebrow">Phase 8.2</p>
          <h1 className="hero__title">Reporting tables.</h1>
          <p className="hero__copy">
            Reporting stays read-only. Filter, sort, paginate, and download the existing report
            projections without introducing export jobs, queues, or new reporting entities.
          </p>

          <div className="panel-grid">
            <article className="panel">
              <h2>Session</h2>
              {loading ? <p>Loading session...</p> : <p>{sessionEmail ?? 'No authenticated API session.'}</p>}
              <p className="panel__muted">Current role: {currentRole ?? 'No active organization'}</p>
            </article>

            <article className="panel">
              <h2>Current Organization</h2>
              {loading ? <p>Loading organization...</p> : null}
              {!loading && currentOrganization?.organization ? (
                <>
                  <p>{currentOrganization.organization.name}</p>
                  <p className="panel__muted">Reports remain available to owner, admin, manager, and analyst.</p>
                </>
              ) : null}
            </article>
          </div>

          <article className="panel">
            <div className="form-actions">
              <h2>Report filters</h2>
              <div className="report-filter-actions">
                <button
                  className="button"
                  type="button"
                  disabled={loading || submitting || !currentOrganization?.organization}
                  onClick={() =>
                    void reloadAllReports(
                      filters,
                      { ...trafficControls, page: 1 },
                      { ...conversionControls, page: 1 },
                      { ...financialControls, page: 1 },
                      { ...batchControls, page: 1 }
                    )
                  }
                >
                  Apply filters
                </button>
                <button
                  className="button"
                  type="button"
                  disabled={loading || submitting}
                  onClick={() =>
                    void reloadAllReports(
                      DEFAULT_GLOBAL_FILTERS,
                      { ...trafficControls, page: 1 },
                      { ...conversionControls, page: 1 },
                      { ...financialControls, page: 1 },
                      { ...batchControls, page: 1 }
                    )
                  }
                >
                  Reset filters
                </button>
              </div>
            </div>

            <div className="report-filter-grid">
              <label className="form-field">
                <span>Start date</span>
                <input
                  className="text-input"
                  type="date"
                  value={filters.startDate}
                  disabled={loading || submitting}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      startDate: event.target.value
                    }))
                  }
                />
              </label>

              <label className="form-field">
                <span>End date</span>
                <input
                  className="text-input"
                  type="date"
                  value={filters.endDate}
                  disabled={loading || submitting}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      endDate: event.target.value
                    }))
                  }
                />
              </label>
            </div>
          </article>

          <ReportPanel
            title="Traffic report"
            bucket={trafficControls.bucket}
            dimension={trafficControls.dimension}
            bucketOptions={BUCKET_OPTIONS}
            dimensionOptions={TRAFFIC_DIMENSIONS}
            pageSize={trafficControls.pageSize}
            pagination={trafficReport?.report.pagination}
            loading={loading}
            submitting={submitting}
            onBucketChange={(nextBucket) =>
              void reloadTraffic({
                ...trafficControls,
                bucket: nextBucket,
                page: 1
              })
            }
            onDimensionChange={(nextDimension) =>
              void reloadTraffic({
                ...trafficControls,
                dimension: nextDimension,
                page: 1
              })
            }
            onPageSizeChange={(nextPageSize) =>
              void reloadTraffic({
                ...trafficControls,
                pageSize: nextPageSize,
                page: 1
              })
            }
            onPreviousPage={() =>
              void reloadTraffic({
                ...trafficControls,
                page: Math.max(1, trafficControls.page - 1)
              })
            }
            onNextPage={() =>
              void reloadTraffic({
                ...trafficControls,
                page: trafficControls.page + 1
              })
            }
            onDownloadCsv={() =>
              void downloadCsv(
                `/reports/traffic?${buildReportQueryString({
                  startDate: filters.startDate,
                  endDate: filters.endDate,
                  bucket: trafficControls.bucket,
                  dimension: trafficControls.dimension,
                  sortBy: trafficControls.sortBy,
                  sortDirection: trafficControls.sortDirection,
                  format: 'csv'
                })}`,
                'traffic-report.csv'
              )
            }
            table={
              <SortableTable
                columns={TRAFFIC_COLUMNS}
                sortBy={trafficControls.sortBy}
                sortDirection={trafficControls.sortDirection}
                rows={(trafficReport?.report.rows ?? []).map((row) => ({
                  bucket_start: formatBucket(row.bucket_start),
                  dimension_name: formatDimension(row.dimension_name),
                  click_count: String(row.click_count),
                  unique_click_count: String(row.unique_click_count)
                }))}
                onSort={(nextSortBy) =>
                  void reloadTraffic({
                    ...trafficControls,
                    sortBy: nextSortBy,
                    sortDirection:
                      trafficControls.sortBy === nextSortBy && trafficControls.sortDirection === 'asc'
                        ? 'desc'
                        : 'asc',
                    page: 1
                  })
                }
              />
            }
          />

          <ReportPanel
            title="Conversion report"
            bucket={conversionControls.bucket}
            dimension={conversionControls.dimension}
            bucketOptions={BUCKET_OPTIONS}
            dimensionOptions={CONVERSION_DIMENSIONS}
            pageSize={conversionControls.pageSize}
            pagination={conversionReport?.report.pagination}
            loading={loading}
            submitting={submitting}
            onBucketChange={(nextBucket) =>
              void reloadConversions({
                ...conversionControls,
                bucket: nextBucket,
                page: 1
              })
            }
            onDimensionChange={(nextDimension) =>
              void reloadConversions({
                ...conversionControls,
                dimension: nextDimension,
                page: 1
              })
            }
            onPageSizeChange={(nextPageSize) =>
              void reloadConversions({
                ...conversionControls,
                pageSize: nextPageSize,
                page: 1
              })
            }
            onPreviousPage={() =>
              void reloadConversions({
                ...conversionControls,
                page: Math.max(1, conversionControls.page - 1)
              })
            }
            onNextPage={() =>
              void reloadConversions({
                ...conversionControls,
                page: conversionControls.page + 1
              })
            }
            onDownloadCsv={() =>
              void downloadCsv(
                `/reports/conversions?${buildReportQueryString({
                  startDate: filters.startDate,
                  endDate: filters.endDate,
                  bucket: conversionControls.bucket,
                  dimension: conversionControls.dimension,
                  sortBy: conversionControls.sortBy,
                  sortDirection: conversionControls.sortDirection,
                  format: 'csv'
                })}`,
                'conversion-report.csv'
              )
            }
            table={
              <SortableTable
                columns={CONVERSION_COLUMNS}
                sortBy={conversionControls.sortBy}
                sortDirection={conversionControls.sortDirection}
                rows={(conversionReport?.report.rows ?? []).map((row) => ({
                  bucket_start: formatBucket(row.bucket_start),
                  dimension_name: formatDimension(row.dimension_name),
                  click_count: String(row.click_count),
                  received_conversion_count: String(row.received_conversion_count),
                  finalized_conversion_count: String(row.finalized_conversion_count),
                  rejected_conversion_count: String(row.rejected_conversion_count),
                  event_conversion_rate: row.event_conversion_rate
                }))}
                onSort={(nextSortBy) =>
                  void reloadConversions({
                    ...conversionControls,
                    sortBy: nextSortBy,
                    sortDirection:
                      conversionControls.sortBy === nextSortBy &&
                      conversionControls.sortDirection === 'asc'
                        ? 'desc'
                        : 'asc',
                    page: 1
                  })
                }
              />
            }
          />

          <ReportPanel
            title="Financial report"
            bucket={financialControls.bucket}
            dimension={financialControls.dimension}
            bucketOptions={BUCKET_OPTIONS}
            dimensionOptions={FINANCIAL_DIMENSIONS}
            pageSize={financialControls.pageSize}
            pagination={financialReport?.report.pagination}
            loading={loading}
            submitting={submitting}
            onBucketChange={(nextBucket) =>
              void reloadFinancial({
                ...financialControls,
                bucket: nextBucket,
                page: 1
              })
            }
            onDimensionChange={(nextDimension) =>
              void reloadFinancial({
                ...financialControls,
                dimension: nextDimension,
                page: 1
              })
            }
            onPageSizeChange={(nextPageSize) =>
              void reloadFinancial({
                ...financialControls,
                pageSize: nextPageSize,
                page: 1
              })
            }
            onPreviousPage={() =>
              void reloadFinancial({
                ...financialControls,
                page: Math.max(1, financialControls.page - 1)
              })
            }
            onNextPage={() =>
              void reloadFinancial({
                ...financialControls,
                page: financialControls.page + 1
              })
            }
            onDownloadCsv={() =>
              void downloadCsv(
                `/reports/financial?${buildReportQueryString({
                  startDate: filters.startDate,
                  endDate: filters.endDate,
                  bucket: financialControls.bucket,
                  dimension: financialControls.dimension,
                  sortBy: financialControls.sortBy,
                  sortDirection: financialControls.sortDirection,
                  format: 'csv'
                })}`,
                'financial-report.csv'
              )
            }
            table={
              <SortableTable
                columns={FINANCIAL_COLUMNS}
                sortBy={financialControls.sortBy}
                sortDirection={financialControls.sortDirection}
                rows={(financialReport?.report.rows ?? []).map((row) => ({
                  bucket_start: formatBucket(row.bucket_start),
                  dimension_name: formatDimension(row.dimension_name),
                  advertiser_payout_total: row.advertiser_payout_total,
                  original_publisher_payout_total: row.original_publisher_payout_total,
                  positive_adjustment_total: row.positive_adjustment_total,
                  negative_adjustment_total: row.negative_adjustment_total,
                  effective_publisher_payout_total: row.effective_publisher_payout_total,
                  earnings_per_click: row.earnings_per_click,
                  effective_earnings_per_click: row.effective_earnings_per_click
                }))}
                onSort={(nextSortBy) =>
                  void reloadFinancial({
                    ...financialControls,
                    sortBy: nextSortBy,
                    sortDirection:
                      financialControls.sortBy === nextSortBy &&
                      financialControls.sortDirection === 'asc'
                        ? 'desc'
                        : 'asc',
                    page: 1
                  })
                }
              />
            }
          />

          <ReportPanel
            title="Payout batch report"
            bucket={batchControls.bucket}
            dimension={batchControls.dimension}
            bucketOptions={BUCKET_OPTIONS}
            dimensionOptions={BATCH_DIMENSIONS}
            pageSize={batchControls.pageSize}
            pagination={payoutBatchReport?.report.pagination}
            loading={loading}
            submitting={submitting}
            onBucketChange={(nextBucket) =>
              void reloadPayoutBatches({
                ...batchControls,
                bucket: nextBucket,
                page: 1
              })
            }
            onDimensionChange={() => void reloadPayoutBatches(batchControls)}
            onPageSizeChange={(nextPageSize) =>
              void reloadPayoutBatches({
                ...batchControls,
                pageSize: nextPageSize,
                page: 1
              })
            }
            onPreviousPage={() =>
              void reloadPayoutBatches({
                ...batchControls,
                page: Math.max(1, batchControls.page - 1)
              })
            }
            onNextPage={() =>
              void reloadPayoutBatches({
                ...batchControls,
                page: batchControls.page + 1
              })
            }
            onDownloadCsv={() =>
              void downloadCsv(
                `/reports/payout-batches?${buildReportQueryString({
                  startDate: filters.startDate,
                  endDate: filters.endDate,
                  bucket: batchControls.bucket,
                  dimension: batchControls.dimension,
                  sortBy: batchControls.sortBy,
                  sortDirection: batchControls.sortDirection,
                  format: 'csv'
                })}`,
                'payout-batch-report.csv'
              )
            }
            table={
              <SortableTable
                columns={BATCH_COLUMNS}
                sortBy={batchControls.sortBy}
                sortDirection={batchControls.sortDirection}
                rows={(payoutBatchReport?.report.rows ?? []).map((row) => ({
                  batch_id: row.batch_id ?? 'n/a',
                  batch_status: row.batch_status ?? 'n/a',
                  approved_at: row.approved_at ? formatBucket(row.approved_at) : 'n/a',
                  exported_at: row.exported_at ? formatBucket(row.exported_at) : 'n/a',
                  reconciled_at: row.reconciled_at ? formatBucket(row.reconciled_at) : 'n/a',
                  approved_batch_count: String(row.approved_batch_count),
                  exported_batch_count: String(row.exported_batch_count),
                  reconciled_batch_count: String(row.reconciled_batch_count)
                }))}
                onSort={(nextSortBy) =>
                  void reloadPayoutBatches({
                    ...batchControls,
                    sortBy: nextSortBy,
                    sortDirection:
                      batchControls.sortBy === nextSortBy && batchControls.sortDirection === 'asc'
                        ? 'desc'
                        : 'asc',
                    page: 1
                  })
                }
              />
            }
          />

          {error ? <p className="error-banner">{error}</p> : null}
        </div>
      </section>
    </main>
  );
}

function ReportPanel<TDimension extends string>(props: {
  title: string;
  bucket: ReportBucket;
  dimension: TDimension;
  bucketOptions: ReportBucket[];
  dimensionOptions: TDimension[];
  pageSize: PageSize;
  pagination:
    | {
        page: number;
        page_size: number;
        total_rows: number;
        total_pages: number;
      }
    | undefined;
  loading: boolean;
  submitting: boolean;
  onBucketChange(bucket: ReportBucket): void;
  onDimensionChange(dimension: TDimension): void;
  onPageSizeChange(pageSize: PageSize): void;
  onPreviousPage(): void;
  onNextPage(): void;
  onDownloadCsv(): void;
  table: ReactNode;
}) {
  return (
    <article className="panel">
      <div className="panel-grid">
        <div className="form-actions">
          <h2>{props.title}</h2>
          <button
            className="button"
            type="button"
            disabled={props.loading || props.submitting}
            onClick={props.onDownloadCsv}
          >
            Download CSV
          </button>
        </div>

        <div className="report-filter-grid">
          <label className="form-field">
            <span>Bucket</span>
            <select
              className="text-input"
              value={props.bucket}
              disabled={props.loading || props.submitting}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                props.onBucketChange(event.target.value as ReportBucket)
              }
            >
              {props.bucketOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span>Dimension</span>
            <select
              className="text-input"
              value={props.dimension}
              disabled={props.loading || props.submitting}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                props.onDimensionChange(event.target.value as TDimension)
              }
            >
              {props.dimensionOptions.map((option) => (
                <option key={option} value={option}>
                  {formatDimensionOption(option)}
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span>Page size</span>
            <select
              className="text-input"
              value={props.pageSize}
              disabled={props.loading || props.submitting}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                props.onPageSizeChange(Number.parseInt(event.target.value, 10) as PageSize)
              }
            >
              {PAGE_SIZE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>

        {props.loading ? <p>Loading report...</p> : props.table}

        {props.pagination ? (
          <div className="report-pagination">
            <p className="panel__muted">
              Page {props.pagination.page} of {props.pagination.total_pages}. Rows:{' '}
              {props.pagination.total_rows}.
            </p>
            <div className="form-actions">
              <button
                className="button"
                type="button"
                disabled={props.loading || props.submitting || props.pagination.page <= 1}
                onClick={props.onPreviousPage}
              >
                Previous
              </button>
              <button
                className="button"
                type="button"
                disabled={
                  props.loading ||
                  props.submitting ||
                  props.pagination.page >= props.pagination.total_pages
                }
                onClick={props.onNextPage}
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}

function SortableTable<TSortBy extends string>(props: {
  columns: TableColumn<TSortBy>[];
  sortBy: TSortBy;
  sortDirection: ReportSortDirection;
  rows: Array<Record<string, string>>;
  onSort(sortBy: TSortBy): void;
}) {
  if (props.rows.length === 0) {
    return <p className="panel__muted">No report rows are available for the current selection.</p>;
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {props.columns.map((column) => (
              <th key={column.key}>
                <button
                  className="table-sort"
                  type="button"
                  onClick={() => props.onSort(column.key)}
                >
                  <span>{column.label}</span>
                  <span className="table-sort__state">
                    {props.sortBy === column.key
                      ? props.sortDirection === 'asc'
                        ? 'ASC'
                        : 'DESC'
                      : 'SORT'}
                  </span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {props.rows.map((row, index) => (
            <tr key={`${index}-${row[props.columns[0].key] ?? 'row'}`}>
              {props.columns.map((column) => (
                <td key={`${index}-${column.key}`}>{row[column.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function buildReportQueryString(config: {
  startDate?: string;
  endDate?: string;
  bucket: ReportBucket;
  dimension: string;
  sortBy: string;
  sortDirection: ReportSortDirection;
  page?: number;
  pageSize?: number;
  format?: 'json' | 'csv';
}) {
  const params = new URLSearchParams();

  if (config.startDate) {
    params.set('start_date', config.startDate);
  }

  if (config.endDate) {
    params.set('end_date', config.endDate);
  }

  params.set('bucket', config.bucket);
  params.set('dimension', config.dimension);
  params.set('sort_by', config.sortBy);
  params.set('sort_direction', config.sortDirection);

  if (config.page != null) {
    params.set('page', String(config.page));
  }

  if (config.pageSize != null) {
    params.set('page_size', String(config.pageSize));
  }

  if (config.format) {
    params.set('format', config.format);
  }

  return params.toString();
}

function syncTrafficControls(nextControls: TrafficControls, report: TrafficReportResponse): TrafficControls {
  return {
    ...nextControls,
    page: report.report.pagination.page,
    pageSize: report.report.pagination.page_size as PageSize,
    sortBy: report.report.sorting.sort_by,
    sortDirection: report.report.sorting.sort_direction
  };
}

function syncConversionControls(
  nextControls: ConversionControls,
  report: ConversionReportResponse
): ConversionControls {
  return {
    ...nextControls,
    page: report.report.pagination.page,
    pageSize: report.report.pagination.page_size as PageSize,
    sortBy: report.report.sorting.sort_by,
    sortDirection: report.report.sorting.sort_direction
  };
}

function syncFinancialControls(
  nextControls: FinancialControls,
  report: FinancialReportResponse
): FinancialControls {
  return {
    ...nextControls,
    page: report.report.pagination.page,
    pageSize: report.report.pagination.page_size as PageSize,
    sortBy: report.report.sorting.sort_by,
    sortDirection: report.report.sorting.sort_direction
  };
}

function syncBatchControls(
  nextControls: BatchControls,
  report: PayoutBatchReportResponse
): BatchControls {
  return {
    ...nextControls,
    page: report.report.pagination.page,
    pageSize: report.report.pagination.page_size as PageSize,
    sortBy: report.report.sorting.sort_by,
    sortDirection: report.report.sorting.sort_direction
  };
}

function formatBucket(value: string) {
  return value.slice(0, 10);
}

function formatDimension(value: string | null) {
  return value ?? 'all';
}

function formatDimensionOption(value: string) {
  return value.replace(/_/g, ' ');
}
