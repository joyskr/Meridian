import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createInternalFixture } from '../helpers/internal-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-admin-internal@example.com'
});

try {
  const fixture = await createInternalFixture(context);

  const search = await fixture.platformAdminAgent.get(
    '/internal/search?q=internal%20fixture&entity_type=all&sort_by=display_label&sort_direction=asc&page=1&page_size=5'
  );
  assert.equal(search.status, 200);
  assert.deepEqual(Object.keys(search.body).sort(), ['filters', 'pagination', 'results', 'sorting']);
  assert.deepEqual(Object.keys(search.body.filters).sort(), ['entity_type', 'q']);
  assert.deepEqual(Object.keys(search.body.pagination).sort(), [
    'page',
    'page_size',
    'total_pages',
    'total_rows'
  ]);
  assert.deepEqual(Object.keys(search.body.sorting).sort(), ['sort_by', 'sort_direction']);
  assert.deepEqual(Object.keys(search.body.results[0]).sort(), [
    'display_label',
    'entity_type',
    'public_id',
    'summary'
  ]);

  const organizations = await fixture.platformAdminAgent.get(
    '/internal/organizations?sort_by=name&sort_direction=asc&page=1&page_size=5'
  );
  assert.equal(organizations.status, 200);
  assert.deepEqual(Object.keys(organizations.body).sort(), [
    'filters',
    'organizations',
    'pagination',
    'sorting'
  ]);
  assert.deepEqual(Object.keys(organizations.body.organizations[0]).sort(), [
    'created_at',
    'name',
    'organization_id',
    'updated_at'
  ]);

  const userDetail = await fixture.platformAdminAgent.get(`/internal/users/${fixture.managedUserId}`);
  assert.equal(userDetail.status, 200);
  assert.deepEqual(Object.keys(userDetail.body).sort(), ['user']);
  assert.deepEqual(Object.keys(userDetail.body.user).sort(), [
    'created_at',
    'email',
    'email_verified',
    'updated_at',
    'user_id'
  ]);
  assert.equal('password_hash' in userDetail.body.user, false);

  const payoutBatchDetail = await fixture.platformAdminAgent.get(`/internal/payout-batches/${fixture.payoutBatchId}`);
  assert.equal(payoutBatchDetail.status, 200);
  assert.deepEqual(Object.keys(payoutBatchDetail.body.payout_batch).sort(), [
    'approved_at',
    'batch_id',
    'created_at',
    'effective_publisher_total',
    'exported_at',
    'organization',
    'original_publisher_total',
    'payout_count',
    'reconciled_at',
    'status',
    'updated_at'
  ]);

  const subscription = await fixture.platformAdminAgent.get(`/internal/subscriptions/${fixture.subscriptionId}`);
  assert.equal(subscription.status, 200);
  assert.deepEqual(Object.keys(subscription.body.subscription.plan).sort(), ['code', 'id', 'name', 'status']);

  console.log('internal contract checks passed');
} finally {
  await context.close();
}
