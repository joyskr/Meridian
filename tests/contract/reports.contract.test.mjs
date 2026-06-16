import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';
import { createReportingFixture } from '../helpers/report-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-report-contract@example.com');
  const { agent } = await loginAgent(context, 'owner-report-contract@example.com');
  await createOrganization(agent, 'Report Contract Agency');
  await createReportingFixture(context, agent);

  const traffic = await agent.get(
    '/reports/traffic?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=offer&sort_by=click_count&sort_direction=desc&page=1&page_size=10'
  );
  assert.equal(traffic.status, 200);
  assert.deepEqual(Object.keys(traffic.body).sort(), ['report']);
  assert.deepEqual(Object.keys(traffic.body.report).sort(), [
    'bucket',
    'dimension',
    'filters',
    'pagination',
    'rows',
    'sorting'
  ]);
  assert.deepEqual(Object.keys(traffic.body.report.filters).sort(), ['end_date', 'start_date']);
  assert.deepEqual(Object.keys(traffic.body.report.sorting).sort(), ['sort_by', 'sort_direction']);
  assert.deepEqual(Object.keys(traffic.body.report.pagination).sort(), [
    'page',
    'page_size',
    'total_pages',
    'total_rows'
  ]);
  assert.deepEqual(Object.keys(traffic.body.report.rows[0]).sort(), [
    'bucket_start',
    'click_count',
    'dimension_id',
    'dimension_name',
    'unique_click_count'
  ]);

  const conversions = await agent.get(
    '/reports/conversions?bucket=month&dimension=event_type&sort_by=event_conversion_rate&sort_direction=desc&page=1&page_size=10'
  );
  assert.equal(conversions.status, 200);
  assert.deepEqual(Object.keys(conversions.body.report.rows[0]).sort(), [
    'bucket_start',
    'click_count',
    'dimension_id',
    'dimension_name',
    'event_conversion_rate',
    'finalized_conversion_count',
    'received_conversion_count',
    'rejected_conversion_count'
  ]);

  const financial = await agent.get(
    '/reports/financial?bucket=day&dimension=advertiser&sort_by=effective_publisher_payout_total&sort_direction=desc&page=1&page_size=10'
  );
  assert.equal(financial.status, 200);
  assert.deepEqual(Object.keys(financial.body.report.rows[0]).sort(), [
    'advertiser_payout_total',
    'bucket_start',
    'click_count',
    'dimension_id',
    'dimension_name',
    'earnings_per_click',
    'effective_earnings_per_click',
    'effective_publisher_payout_total',
    'negative_adjustment_total',
    'original_publisher_payout_total',
    'positive_adjustment_total'
  ]);

  const payoutBatches = await agent.get(
    '/reports/payout-batches?bucket=day&dimension=batch&sort_by=approved_at&sort_direction=asc&page=1&page_size=10'
  );
  assert.equal(payoutBatches.status, 200);
  assert.deepEqual(Object.keys(payoutBatches.body.report.rows[0]).sort(), [
    'approved_at',
    'approved_batch_count',
    'batch_id',
    'batch_status',
    'bucket_start',
    'exported_at',
    'exported_batch_count',
    'reconciled_at',
    'reconciled_batch_count'
  ]);

  console.log('reports contract checks passed');
} finally {
  await context.close();
}
