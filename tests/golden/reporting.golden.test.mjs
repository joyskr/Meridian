import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';
import { createReportingFixture } from '../helpers/report-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-report-golden@example.com');
  const { agent } = await loginAgent(context, 'owner-report-golden@example.com');
  await createOrganization(agent, 'Report Golden Agency');
  const fixture = await createReportingFixture(context, agent);

  const [traffic, filteredTraffic, paginatedTraffic, conversions, financial, payoutBatches] =
    await Promise.all([
      agent.get(
        '/reports/traffic?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=none&sort_by=bucket_start&sort_direction=asc&page=1&page_size=25'
      ),
      agent.get(
        '/reports/traffic?start_date=2026-02-01&end_date=2026-02-28&bucket=day&dimension=none&sort_by=bucket_start&sort_direction=asc&page=1&page_size=25'
      ),
      agent.get(
        '/reports/traffic?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=none&sort_by=bucket_start&sort_direction=asc&page=2&page_size=1'
      ),
      agent.get(
        '/reports/conversions?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=none&sort_by=bucket_start&sort_direction=asc&page=1&page_size=25'
      ),
      agent.get(
        '/reports/financial?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=none&sort_by=bucket_start&sort_direction=asc&page=1&page_size=25'
      ),
      agent.get(
        '/reports/payout-batches?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=batch&sort_by=approved_at&sort_direction=asc&page=1&page_size=25'
      )
    ]);

  assert.equal(traffic.status, 200);
  assert.equal(filteredTraffic.status, 200);
  assert.equal(paginatedTraffic.status, 200);
  assert.equal(conversions.status, 200);
  assert.equal(financial.status, 200);
  assert.equal(payoutBatches.status, 200);

  const golden = {
    filters: traffic.body.report.filters,
    sorting: traffic.body.report.sorting,
    pagination: traffic.body.report.pagination,
    traffic: traffic.body.report.rows.map((row) => ({
      bucket_start: row.bucket_start.slice(0, 10),
      click_count: row.click_count,
      unique_click_count: row.unique_click_count
    })),
    filteredTraffic: filteredTraffic.body.report.rows.map((row) => ({
      bucket_start: row.bucket_start.slice(0, 10),
      click_count: row.click_count,
      unique_click_count: row.unique_click_count
    })),
    paginatedTraffic: {
      pagination: paginatedTraffic.body.report.pagination,
      rows: paginatedTraffic.body.report.rows.map((row) => ({
        bucket_start: row.bucket_start.slice(0, 10),
        click_count: row.click_count,
        unique_click_count: row.unique_click_count
      }))
    },
    conversions: conversions.body.report.rows.map((row) => ({
      bucket_start: row.bucket_start.slice(0, 10),
      click_count: row.click_count,
      received_conversion_count: row.received_conversion_count,
      finalized_conversion_count: row.finalized_conversion_count,
      rejected_conversion_count: row.rejected_conversion_count,
      event_conversion_rate: row.event_conversion_rate
    })),
    financial: financial.body.report.rows.map((row) => ({
      bucket_start: row.bucket_start.slice(0, 10),
      advertiser_payout_total: row.advertiser_payout_total,
      original_publisher_payout_total: row.original_publisher_payout_total,
      positive_adjustment_total: row.positive_adjustment_total,
      negative_adjustment_total: row.negative_adjustment_total,
      effective_publisher_payout_total: row.effective_publisher_payout_total,
      earnings_per_click: row.earnings_per_click,
      effective_earnings_per_click: row.effective_earnings_per_click
    })),
    payoutBatches: payoutBatches.body.report.rows.map((row) => ({
      batch_id: row.batch_id,
      batch_status: row.batch_status,
      approved_batch_count: row.approved_batch_count,
      exported_batch_count: row.exported_batch_count,
      reconciled_batch_count: row.reconciled_batch_count
    }))
  };

  assert.deepEqual(golden, {
    filters: {
      start_date: '2026-01-01',
      end_date: '2026-02-28'
    },
    sorting: {
      sort_by: 'bucket_start',
      sort_direction: 'asc'
    },
    pagination: {
      page: 1,
      page_size: 25,
      total_rows: 2,
      total_pages: 1
    },
    traffic: [
      { bucket_start: '2026-01-06', click_count: 2, unique_click_count: 1 },
      { bucket_start: '2026-02-11', click_count: 1, unique_click_count: 1 }
    ],
    filteredTraffic: [{ bucket_start: '2026-02-11', click_count: 1, unique_click_count: 1 }],
    paginatedTraffic: {
      pagination: {
        page: 2,
        page_size: 1,
        total_rows: 2,
        total_pages: 2
      },
      rows: [{ bucket_start: '2026-02-11', click_count: 1, unique_click_count: 1 }]
    },
    conversions: [
      {
        bucket_start: '2026-01-06',
        click_count: 2,
        received_conversion_count: 4,
        finalized_conversion_count: 3,
        rejected_conversion_count: 1,
        event_conversion_rate: '1.5000'
      },
      {
        bucket_start: '2026-02-10',
        click_count: 0,
        received_conversion_count: 1,
        finalized_conversion_count: 1,
        rejected_conversion_count: 0,
        event_conversion_rate: '0.0000'
      },
      {
        bucket_start: '2026-02-11',
        click_count: 1,
        received_conversion_count: 0,
        finalized_conversion_count: 0,
        rejected_conversion_count: 0,
        event_conversion_rate: '0.0000'
      }
    ],
    financial: [
      {
        bucket_start: '2026-01-06',
        advertiser_payout_total: '28.00',
        original_publisher_payout_total: '22.40',
        positive_adjustment_total: '1.00',
        negative_adjustment_total: '0.50',
        effective_publisher_payout_total: '22.90',
        earnings_per_click: '11.2000',
        effective_earnings_per_click: '11.4500'
      },
      {
        bucket_start: '2026-02-10',
        advertiser_payout_total: '10.00',
        original_publisher_payout_total: '8.00',
        positive_adjustment_total: '2.00',
        negative_adjustment_total: '0.00',
        effective_publisher_payout_total: '10.00',
        earnings_per_click: '0.0000',
        effective_earnings_per_click: '0.0000'
      },
      {
        bucket_start: '2026-02-11',
        advertiser_payout_total: '0.00',
        original_publisher_payout_total: '0.00',
        positive_adjustment_total: '0.00',
        negative_adjustment_total: '0.00',
        effective_publisher_payout_total: '0.00',
        earnings_per_click: '0.0000',
        effective_earnings_per_click: '0.0000'
      }
    ],
    payoutBatches: [
      {
        batch_id: fixture.batchId,
        batch_status: 'reconciled',
        approved_batch_count: 1,
        exported_batch_count: 1,
        reconciled_batch_count: 1
      }
    ]
  });

  console.log('reporting golden-data checks passed');
} finally {
  await context.close();
}
