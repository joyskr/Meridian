import { Router, type Response } from 'express';
import type { RuntimeConfig } from '../platform/config/env.js';
import type { AuthService } from '../modules/auth/auth-service.js';
import type { MembershipService } from '../modules/memberships/membership-service.js';
import type { ReportService } from '../modules/reports/report-service.js';
import {
  conversionReportQuerySchema,
  financialReportQuerySchema,
  payoutBatchReportQuerySchema,
  trafficReportQuerySchema
} from '../modules/reports/report-schema.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { parseBody } from '../platform/http/validation.js';

type ReportsRouterDependencies = {
  authService: AuthService;
  membershipService: MembershipService;
  reportService: ReportService;
  config: RuntimeConfig;
};

export function createReportsRouter({
  authService,
  membershipService,
  reportService,
  config
}: ReportsRouterDependencies) {
  const router = Router();

  router.get('/reports/traffic', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const query = parseBody(trafficReportQuerySchema, request.query);
      const result = await reportService.getTrafficReport(organizationActor, {
        start_date: query.start_date,
        end_date: query.end_date,
        bucket: query.bucket,
        dimension: query.dimension,
        sort_by: query.sort_by,
        sort_direction: query.sort_direction,
        page: query.page,
        page_size: query.page_size,
        paginate: query.format !== 'csv'
      });

      if (query.format === 'csv') {
        sendCsv(
          response,
          'traffic-report.csv',
          result.report.rows.map((row) => ({
            bucket_start: row.bucket_start,
            dimension_id: row.dimension_id,
            dimension_name: row.dimension_name,
            click_count: row.click_count,
            unique_click_count: row.unique_click_count
          }))
        );
        return;
      }

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/reports/conversions', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const query = parseBody(conversionReportQuerySchema, request.query);
      const result = await reportService.getConversionReport(organizationActor, {
        start_date: query.start_date,
        end_date: query.end_date,
        bucket: query.bucket,
        dimension: query.dimension,
        sort_by: query.sort_by,
        sort_direction: query.sort_direction,
        page: query.page,
        page_size: query.page_size,
        paginate: query.format !== 'csv'
      });

      if (query.format === 'csv') {
        sendCsv(
          response,
          'conversion-report.csv',
          result.report.rows.map((row) => ({
            bucket_start: row.bucket_start,
            dimension_id: row.dimension_id,
            dimension_name: row.dimension_name,
            click_count: row.click_count,
            received_conversion_count: row.received_conversion_count,
            finalized_conversion_count: row.finalized_conversion_count,
            rejected_conversion_count: row.rejected_conversion_count,
            event_conversion_rate: row.event_conversion_rate
          }))
        );
        return;
      }

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/reports/financial', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const query = parseBody(financialReportQuerySchema, request.query);
      const result = await reportService.getFinancialReport(organizationActor, {
        start_date: query.start_date,
        end_date: query.end_date,
        bucket: query.bucket,
        dimension: query.dimension,
        sort_by: query.sort_by,
        sort_direction: query.sort_direction,
        page: query.page,
        page_size: query.page_size,
        paginate: query.format !== 'csv'
      });

      if (query.format === 'csv') {
        sendCsv(
          response,
          'financial-report.csv',
          result.report.rows.map((row) => ({
            bucket_start: row.bucket_start,
            dimension_id: row.dimension_id,
            dimension_name: row.dimension_name,
            click_count: row.click_count,
            advertiser_payout_total: row.advertiser_payout_total,
            original_publisher_payout_total: row.original_publisher_payout_total,
            positive_adjustment_total: row.positive_adjustment_total,
            negative_adjustment_total: row.negative_adjustment_total,
            effective_publisher_payout_total: row.effective_publisher_payout_total,
            earnings_per_click: row.earnings_per_click,
            effective_earnings_per_click: row.effective_earnings_per_click
          }))
        );
        return;
      }

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/reports/payout-batches', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const query = parseBody(payoutBatchReportQuerySchema, request.query);
      const result = await reportService.getPayoutBatchReport(organizationActor, {
        start_date: query.start_date,
        end_date: query.end_date,
        bucket: query.bucket,
        dimension: query.dimension,
        sort_by: query.sort_by,
        sort_direction: query.sort_direction,
        page: query.page,
        page_size: query.page_size,
        paginate: query.format !== 'csv'
      });

      if (query.format === 'csv') {
        sendCsv(
          response,
          'payout-batch-report.csv',
          result.report.rows.map((row) => ({
            bucket_start: row.bucket_start,
            batch_id: row.batch_id,
            batch_status: row.batch_status,
            approved_at: row.approved_at,
            exported_at: row.exported_at,
            reconciled_at: row.reconciled_at,
            approved_batch_count: row.approved_batch_count,
            exported_batch_count: row.exported_batch_count,
            reconciled_batch_count: row.reconciled_batch_count
          }))
        );
        return;
      }

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

function sendCsv(response: Response, filename: string, rows: Array<Record<string, string | number | null>>) {
  const csv = serializeCsv(rows);
  response.setHeader('Content-Type', 'text/csv; charset=utf-8');
  response.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  response.status(200).send(csv);
}

function serializeCsv(rows: Array<Record<string, string | number | null>>) {
  if (rows.length === 0) {
    return '';
  }

  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((header) => escapeCsvValue(row[header]))
        .join(',')
    )
  ];

  return lines.join('\n');
}

function escapeCsvValue(value: string | number | null) {
  if (value == null) {
    return '';
  }

  const stringValue = String(value);
  if (!/[",\n]/.test(stringValue)) {
    return stringValue;
  }

  return `"${stringValue.replace(/"/g, '""')}"`;
}
