import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createInternalFixture } from '../helpers/internal-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-admin-internal@example.com'
});

try {
  const fixture = await createInternalFixture(context);

  const search = await fixture.platformAdminAgent.get(
    '/internal/search?q=reporting&entity_type=offer&sort_by=display_label&sort_direction=asc&page=1&page_size=5'
  );
  assert.equal(search.status, 200);
  assert.ok(search.body.results.some((row) => row.public_id === fixture.reportingFixture.offer.id));

  const organizationsPage = await fixture.platformAdminAgent.get(
    '/internal/organizations?sort_by=name&sort_direction=asc&page=1&page_size=1'
  );
  assert.equal(organizationsPage.status, 200);
  assert.equal(organizationsPage.body.pagination.page_size, 1);
  assert.equal(organizationsPage.body.pagination.total_rows, 2);

  const usersPage = await fixture.platformAdminAgent.get(
    '/internal/users?q=internal&sort_by=email&sort_direction=asc&page=1&page_size=3'
  );
  assert.equal(usersPage.status, 200);
  assert.equal(usersPage.body.filters.q, 'internal');
  assert.equal(usersPage.body.pagination.page, 1);

  const payoutBatchDetail = await fixture.platformAdminAgent.get(`/internal/payout-batches/${fixture.payoutBatchId}`);
  assert.equal(payoutBatchDetail.status, 200);
  assert.equal(payoutBatchDetail.body.payout_batch.batch_id, fixture.payoutBatchId);
  assert.equal(payoutBatchDetail.body.payout_batch.status, 'reconciled');

  const subscriptionDetail = await fixture.platformAdminAgent.get(`/internal/subscriptions/${fixture.subscriptionId}`);
  assert.equal(subscriptionDetail.status, 200);
  assert.equal(subscriptionDetail.body.subscription.organization.id, fixture.organizationA.id);

  console.log('internal operations e2e checks passed');
} finally {
  await context.close();
}
