import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';
import { createReportingFixture } from '../helpers/report-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-report-integration@example.com');
  const { agent } = await loginAgent(context, 'owner-report-integration@example.com');
  await createOrganization(agent, 'Report Integration Agency');
  const fixture = await createReportingFixture(context, agent);

  const traffic = await agent.get('/reports/traffic?bucket=day&dimension=none');
  assert.equal(traffic.status, 200);
  assert.deepEqual(traffic.body.report.pagination, {
    page: 1,
    page_size: 25,
    total_rows: 2,
    total_pages: 1
  });
  assert.deepEqual(
    traffic.body.report.rows.map((row) => [row.bucket_start.slice(0, 10), row.click_count, row.unique_click_count]),
    [
      ['2026-01-06', 2, 1],
      ['2026-02-11', 1, 1]
    ]
  );

  const conversions = await agent.get('/reports/conversions?bucket=month&dimension=event_type');
  assert.equal(conversions.status, 200);
  assert.deepEqual(
    conversions.body.report.rows.map((row) => [row.dimension_id, row.event_conversion_rate]),
    [
      ['deposit', '0.5000'],
      ['lead', '0.5000'],
      ['sale', '0.5000'],
      ['sale', '1.0000']
    ]
  );

  const financial = await agent.get('/reports/financial?bucket=day&dimension=none');
  assert.equal(financial.status, 200);
  assert.deepEqual(
    financial.body.report.rows.map((row) => [
      row.bucket_start.slice(0, 10),
      row.advertiser_payout_total,
      row.original_publisher_payout_total,
      row.positive_adjustment_total,
      row.negative_adjustment_total,
      row.effective_publisher_payout_total
    ]),
    [
      ['2026-01-06', '28.00', '22.40', '1.00', '0.50', '22.90'],
      ['2026-02-10', '10.00', '8.00', '2.00', '0.00', '10.00'],
      ['2026-02-11', '0.00', '0.00', '0.00', '0.00', '0.00']
    ]
  );

  const payoutBatches = await agent.get('/reports/payout-batches?bucket=day&dimension=batch');
  assert.equal(payoutBatches.status, 200);
  assert.equal(payoutBatches.body.report.rows[0].batch_id, fixture.batchId);
  assert.equal(payoutBatches.body.report.rows[0].approved_batch_count, 1);
  assert.equal(payoutBatches.body.report.rows[0].exported_batch_count, 1);
  assert.equal(payoutBatches.body.report.rows[0].reconciled_batch_count, 1);

  const filteredTraffic = await agent.get(
    '/reports/traffic?bucket=day&dimension=none&start_date=2026-02-01&end_date=2026-02-28'
  );
  assert.equal(filteredTraffic.status, 200);
  assert.deepEqual(
    filteredTraffic.body.report.rows.map((row) => row.bucket_start.slice(0, 10)),
    ['2026-02-11']
  );

  const sortedConversions = await agent.get(
    '/reports/conversions?bucket=month&dimension=event_type&sort_by=event_conversion_rate&sort_direction=desc'
  );
  assert.equal(sortedConversions.status, 200);
  assert.deepEqual(
    sortedConversions.body.report.rows.map((row) => [row.dimension_id, row.event_conversion_rate]),
    [
      ['sale', '1.0000'],
      ['deposit', '0.5000'],
      ['lead', '0.5000'],
      ['sale', '0.5000']
    ]
  );

  const paginatedFinancial = await agent.get(
    '/reports/financial?bucket=day&dimension=none&sort_by=bucket_start&sort_direction=asc&page=2&page_size=1'
  );
  assert.equal(paginatedFinancial.status, 200);
  assert.deepEqual(paginatedFinancial.body.report.pagination, {
    page: 2,
    page_size: 1,
    total_rows: 3,
    total_pages: 3
  });
  assert.equal(paginatedFinancial.body.report.rows[0].bucket_start.slice(0, 10), '2026-02-10');

  const trafficCsv = await agent.get(
    '/reports/traffic?bucket=day&dimension=none&start_date=2026-01-01&end_date=2026-02-28&page=2&page_size=1&format=csv'
  );
  assert.equal(trafficCsv.status, 200);
  assert.match(trafficCsv.headers['content-type'], /text\/csv/);
  assert.match(trafficCsv.text, /bucket_start,dimension_id,dimension_name,click_count,unique_click_count/);
  assert.match(trafficCsv.text, /2026-01-06T00:00:00.000Z,,,2,1/);
  assert.match(trafficCsv.text, /2026-02-11T00:00:00.000Z,,,1,1/);

  const financialCsv = await agent.get('/reports/financial?bucket=day&dimension=none&format=csv');
  assert.equal(financialCsv.status, 200);
  assert.match(financialCsv.text, /effective_publisher_payout_total/);
  assert.match(financialCsv.text, /2026-01-06T00:00:00.000Z,,,2,28.00,22.40,1.00,0.50,22.90,11.2000,11.4500/);

  console.log('report integration checks passed');
} finally {
  await context.close();
}
