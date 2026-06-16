import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';
import { createReportingFixture } from '../helpers/report-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-report-e2e@example.com');
  const { agent } = await loginAgent(context, 'owner-report-e2e@example.com');
  await createOrganization(agent, 'Report E2E Agency');
  const fixture = await createReportingFixture(context, agent);

  const traffic = await agent.get(
    '/reports/traffic?start_date=2026-01-01&end_date=2026-02-28&bucket=month&dimension=offer&sort_by=click_count&sort_direction=desc&page=1&page_size=1'
  );
  assert.equal(traffic.status, 200);
  assert.deepEqual(traffic.body.report.filters, {
    start_date: '2026-01-01',
    end_date: '2026-02-28'
  });
  assert.deepEqual(traffic.body.report.sorting, {
    sort_by: 'click_count',
    sort_direction: 'desc'
  });
  assert.deepEqual(traffic.body.report.pagination, {
    page: 1,
    page_size: 1,
    total_rows: 2,
    total_pages: 2
  });
  assert.equal(traffic.body.report.rows[0].dimension_id, fixture.offer.id);
  assert.equal(traffic.body.report.rows[0].click_count, 2);

  const trafficNextPage = await agent.get(
    '/reports/traffic?start_date=2026-01-01&end_date=2026-02-28&bucket=month&dimension=offer&sort_by=click_count&sort_direction=desc&page=2&page_size=1'
  );
  assert.equal(trafficNextPage.status, 200);
  assert.equal(trafficNextPage.body.report.rows[0].click_count, 1);

  const conversions = await agent.get(
    '/reports/conversions?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=offer&sort_by=event_conversion_rate&sort_direction=desc&page=1&page_size=10'
  );
  assert.equal(conversions.status, 200);
  assert.equal(conversions.body.report.rows[0].event_conversion_rate, '1.5000');

  const financial = await agent.get(
    '/reports/financial?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=offer&sort_by=effective_publisher_payout_total&sort_direction=desc&page=1&page_size=10'
  );
  assert.equal(financial.status, 200);
  assert.equal(financial.body.report.rows[0].effective_publisher_payout_total, '22.90');

  const payoutBatches = await agent.get(
    '/reports/payout-batches?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=batch&sort_by=approved_at&sort_direction=asc&page=1&page_size=10'
  );
  assert.equal(payoutBatches.status, 200);
  assert.equal(payoutBatches.body.report.rows[0].batch_id, fixture.batchId);

  const csv = await agent.get(
    '/reports/payout-batches?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=batch&sort_by=approved_at&sort_direction=asc&page=99&page_size=1&format=csv'
  );
  assert.equal(csv.status, 200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.match(csv.text, new RegExp(fixture.batchId));

  console.log('reporting e2e checks passed');
} finally {
  await context.close();
}
