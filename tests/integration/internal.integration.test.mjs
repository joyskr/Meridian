import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createInternalFixture } from '../helpers/internal-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-admin-internal@example.com'
});

try {
  const fixture = await createInternalFixture(context);
  const ownerSession = await fixture.ownerAgentA.get('/auth/session');
  const adminSession = await fixture.platformAdminAgent.get('/auth/session');
  assert.equal(ownerSession.body.user.platform_admin, false);
  assert.equal(adminSession.body.user.platform_admin, true);
  assert.equal((await fixture.ownerAgentA.get('/internal/users')).status, 403);

  const search = await fixture.platformAdminAgent.get(
    '/internal/search?q=internal%20fixture&entity_type=organization&sort_by=display_label&sort_direction=asc&page=1&page_size=5'
  );
  assert.equal(search.status, 200);
  assert.equal(search.body.filters.q, 'internal fixture');
  assert.equal(search.body.filters.entity_type, 'organization');
  assert.ok(search.body.results.length >= 2);

  const organizations = await fixture.platformAdminAgent.get(
    '/internal/organizations?q=internal%20fixture&sort_by=name&sort_direction=asc&page=1&page_size=10'
  );
  assert.equal(organizations.status, 200);
  assert.deepEqual(
    organizations.body.organizations.map((row) => row.organization_id).sort(),
    [fixture.organizationA.id, fixture.organizationB.id].sort()
  );

  const users = await fixture.platformAdminAgent.get(
    '/internal/users?sort_by=email&sort_direction=asc&page=1&page_size=10'
  );
  assert.equal(users.status, 200);
  assert.ok(users.body.users.some((row) => row.email === 'platform-admin-internal@example.com'));

  const conversion = await fixture.platformAdminAgent.get(
    `/internal/conversions/${fixture.reportingFixture.conversions.finalizedA.id}`
  );
  assert.equal(conversion.status, 200);
  assert.equal(conversion.body.conversion.conversion_id, fixture.reportingFixture.conversions.finalizedA.id);
  assert.equal(conversion.body.conversion.organization.id, fixture.organizationA.id);

  const emptySearch = await fixture.platformAdminAgent.get(
    '/internal/search?q=zzzzzzz-no-match&entity_type=all&sort_by=display_label&sort_direction=asc&page=1&page_size=5'
  );
  assert.equal(emptySearch.status, 200);
  assert.deepEqual(emptySearch.body.results, []);

  const missingSubscription = await fixture.platformAdminAgent.get('/internal/subscriptions/sub_missing');
  assert.equal(missingSubscription.status, 404);
  assert.equal(missingSubscription.body.error.code, 'internal_subscription_not_found');

  const auditRows = await context.pool.query(
    `SELECT action, outcome, target_entity_type, target_entity_id, result_count
     FROM internal_audit_logs
     ORDER BY created_at ASC, id ASC`,
    []
  );
  assert.ok(
    auditRows.rows.some(
      (row) =>
        row.action === 'internal.search' &&
        row.outcome === 'success' &&
        row.target_entity_type === 'organization' &&
        row.target_entity_id === '*'
    )
  );
  assert.ok(
    auditRows.rows.some(
      (row) =>
        row.action === 'internal.search' &&
        row.outcome === 'empty_result' &&
        row.target_entity_type === 'search' &&
        row.target_entity_id === '*' &&
        Number(row.result_count) === 0
    )
  );
  assert.ok(
    auditRows.rows.some(
      (row) =>
        row.action === 'internal.subscription.read' &&
        row.outcome === 'not_found' &&
        row.target_entity_id === 'sub_missing'
    )
  );

  console.log('internal integration checks passed');
} finally {
  await context.close();
}
