import assert from 'node:assert/strict';
import { AppError } from '../../apps/api/dist/platform/http/shared-error.js';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  addOrganizationMember,
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';
import { createReportingFixture } from '../helpers/report-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-report-unit@example.com');
  const { agent } = await loginAgent(context, 'owner-report-unit@example.com');
  const createdOrganization = await createOrganization(agent, 'Report Unit Agency');
  const organizationId = createdOrganization.organization.id;

  await addOrganizationMember(context, {
    organizationId,
    email: 'viewer-report-unit@example.com',
    role: 'viewer'
  });

  const fixture = await createReportingFixture(context, agent);

  const ownerRow = await context.pool.query(
    `SELECT memberships.id AS membership_id, users.id AS user_id, users.email
     FROM memberships
     INNER JOIN users ON users.id = memberships.user_id
     WHERE memberships.organization_id = $1
       AND users.email = $2
     LIMIT 1`,
    [organizationId, 'owner-report-unit@example.com']
  );

  const viewerRow = await context.pool.query(
    `SELECT memberships.id AS membership_id, users.id AS user_id, users.email
     FROM memberships
     INNER JOIN users ON users.id = memberships.user_id
     WHERE memberships.organization_id = $1
       AND users.email = $2
     LIMIT 1`,
    [organizationId, 'viewer-report-unit@example.com']
  );

  const ownerActor = {
    organizationId,
    sessionId: 'sess-owner',
    user: {
      id: ownerRow.rows[0].user_id,
      email: ownerRow.rows[0].email
    },
    membership: {
      id: ownerRow.rows[0].membership_id,
      role: 'owner',
      status: 'active'
    }
  };

  const viewerActor = {
    organizationId,
    sessionId: 'sess-viewer',
    user: {
      id: viewerRow.rows[0].user_id,
      email: viewerRow.rows[0].email
    },
    membership: {
      id: viewerRow.rows[0].membership_id,
      role: 'viewer',
      status: 'active'
    }
  };

  const trafficDay = await context.runtime.reportService.getTrafficReport(ownerActor, {
    bucket: 'day',
    dimension: 'none',
    sort_by: 'bucket_start',
    sort_direction: 'asc',
    page: 1,
    page_size: 25
  });
  assert.deepEqual(trafficDay.report.filters, {
    start_date: null,
    end_date: null
  });
  assert.deepEqual(trafficDay.report.pagination, {
    page: 1,
    page_size: 25,
    total_rows: 2,
    total_pages: 1
  });
  assert.deepEqual(trafficDay.report.rows.map((row) => [row.bucket_start.slice(0, 10), row.click_count, row.unique_click_count]), [
    ['2026-01-06', 2, 1],
    ['2026-02-11', 1, 1]
  ]);

  const trafficMonth = await context.runtime.reportService.getTrafficReport(ownerActor, {
    bucket: 'month',
    dimension: 'offer',
    sort_by: 'bucket_start',
    sort_direction: 'asc',
    page: 1,
    page_size: 25
  });
  assert.equal(trafficMonth.report.rows[0].dimension_id, fixture.offer.id);
  assert.deepEqual(
    trafficMonth.report.rows.map((row) => [row.bucket_start.slice(0, 10), row.click_count, row.unique_click_count]),
    [
      ['2026-01-01', 2, 1],
      ['2026-02-01', 1, 1]
    ]
  );

  const conversionsDay = await context.runtime.reportService.getConversionReport(ownerActor, {
    bucket: 'day',
    dimension: 'none',
    sort_by: 'bucket_start',
    sort_direction: 'asc',
    page: 1,
    page_size: 25
  });
  assert.deepEqual(
    conversionsDay.report.rows.map((row) => [
      row.bucket_start.slice(0, 10),
      row.click_count,
      row.received_conversion_count,
      row.finalized_conversion_count,
      row.rejected_conversion_count,
      row.event_conversion_rate
    ]),
    [
      ['2026-01-06', 2, 4, 3, 1, '1.5000'],
      ['2026-02-10', 0, 1, 1, 0, '0.0000'],
      ['2026-02-11', 1, 0, 0, 0, '0.0000']
    ]
  );

  const conversionsMonthByEvent = await context.runtime.reportService.getConversionReport(ownerActor, {
    bucket: 'month',
    dimension: 'event_type',
    sort_by: 'bucket_start',
    sort_direction: 'asc',
    page: 1,
    page_size: 25
  });
  assert.deepEqual(
    conversionsMonthByEvent.report.rows.map((row) => [
      row.bucket_start.slice(0, 10),
      row.dimension_id,
      row.click_count,
      row.received_conversion_count,
      row.finalized_conversion_count,
      row.rejected_conversion_count,
      row.event_conversion_rate
    ]),
    [
      ['2026-01-01', 'deposit', 2, 1, 1, 0, '0.5000'],
      ['2026-01-01', 'lead', 2, 1, 1, 0, '0.5000'],
      ['2026-01-01', 'sale', 2, 2, 1, 1, '0.5000'],
      ['2026-02-01', 'sale', 1, 1, 1, 0, '1.0000']
    ]
  );

  const financialDay = await context.runtime.reportService.getFinancialReport(ownerActor, {
    bucket: 'day',
    dimension: 'none',
    sort_by: 'bucket_start',
    sort_direction: 'asc',
    page: 1,
    page_size: 25
  });
  assert.deepEqual(
    financialDay.report.rows.map((row) => [
      row.bucket_start.slice(0, 10),
      row.click_count,
      row.advertiser_payout_total,
      row.original_publisher_payout_total,
      row.positive_adjustment_total,
      row.negative_adjustment_total,
      row.effective_publisher_payout_total,
      row.earnings_per_click,
      row.effective_earnings_per_click
    ]),
    [
      ['2026-01-06', 2, '28.00', '22.40', '1.00', '0.50', '22.90', '11.2000', '11.4500'],
      ['2026-02-10', 0, '10.00', '8.00', '2.00', '0.00', '10.00', '0.0000', '0.0000'],
      ['2026-02-11', 1, '0.00', '0.00', '0.00', '0.00', '0.00', '0.0000', '0.0000']
    ]
  );

  const payoutBatches = await context.runtime.reportService.getPayoutBatchReport(ownerActor, {
    bucket: 'day',
    dimension: 'batch',
    sort_by: 'approved_at',
    sort_direction: 'asc',
    page: 1,
    page_size: 25
  });
  assert.deepEqual(
    payoutBatches.report.rows.map((row) => [
      row.batch_id,
      row.batch_status,
      row.approved_batch_count,
      row.exported_batch_count,
      row.reconciled_batch_count
    ]),
    [[fixture.batchId, 'reconciled', 1, 1, 1]]
  );

  const filteredTraffic = await context.runtime.reportService.getTrafficReport(ownerActor, {
    start_date: '2026-02-01',
    end_date: '2026-02-28',
    bucket: 'day',
    dimension: 'none',
    sort_by: 'bucket_start',
    sort_direction: 'asc',
    page: 1,
    page_size: 25
  });
  assert.deepEqual(filteredTraffic.report.rows.map((row) => row.bucket_start.slice(0, 10)), ['2026-02-11']);

  const sortedTraffic = await context.runtime.reportService.getTrafficReport(ownerActor, {
    bucket: 'day',
    dimension: 'none',
    sort_by: 'click_count',
    sort_direction: 'desc',
    page: 1,
    page_size: 25
  });
  assert.deepEqual(sortedTraffic.report.rows.map((row) => row.click_count), [2, 1]);

  const paginatedTraffic = await context.runtime.reportService.getTrafficReport(ownerActor, {
    bucket: 'day',
    dimension: 'none',
    sort_by: 'bucket_start',
    sort_direction: 'asc',
    page: 2,
    page_size: 1
  });
  assert.deepEqual(paginatedTraffic.report.pagination, {
    page: 2,
    page_size: 1,
    total_rows: 2,
    total_pages: 2
  });
  assert.deepEqual(paginatedTraffic.report.rows.map((row) => row.bucket_start.slice(0, 10)), ['2026-02-11']);

  await assert.rejects(
    () =>
      context.runtime.reportService.getTrafficReport(viewerActor, {
        bucket: 'day',
        dimension: 'none',
        sort_by: 'bucket_start',
        sort_direction: 'asc',
        page: 1,
        page_size: 25
      }),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'report_read_forbidden');
      return true;
    }
  );

  console.log('report service unit checks passed');
} finally {
  await context.close();
}
