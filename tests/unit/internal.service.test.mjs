import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createInternalFixture } from '../helpers/internal-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-admin-internal@example.com'
});

try {
  const fixture = await createInternalFixture(context);
  const platformActor = context.runtime.internalService.requirePlatformActor(
    await context.runtime.authService.getAuthenticatedActor(
      fixture.platformAdminRawSessionToken
    )
  );

  const search = await context.runtime.internalService.search(
    platformActor,
    {
      q: 'internal fixture',
      entityType: 'all',
      sortBy: 'display_label',
      sortDirection: 'asc',
      page: 1,
      pageSize: 10
    },
    {
      request_id: 'req-search',
      method: 'GET',
      path: '/internal/search',
      query: {
        q: 'internal fixture'
      },
      ip_hash: 'hashed-ip',
      user_agent: 'unit-test',
      referer: null
    }
  );
  assert.ok(search.results.length >= 2);

  const organization = await context.runtime.internalService.getOrganization(
    platformActor,
    fixture.organizationA.id,
    {
      request_id: 'req-org',
      method: 'GET',
      path: '/internal/organizations',
      query: {},
      ip_hash: 'hashed-ip',
      user_agent: 'unit-test',
      referer: null
    }
  );
  assert.equal(organization.organization.organization_id, fixture.organizationA.id);

  const subscription = await context.runtime.internalService.getSubscription(
    platformActor,
    fixture.subscriptionId,
    {
      request_id: 'req-sub',
      method: 'GET',
      path: '/internal/subscriptions',
      query: {},
      ip_hash: 'hashed-ip',
      user_agent: 'unit-test',
      referer: null
    }
  );
  assert.equal(subscription.subscription.subscription_id, fixture.subscriptionId);

  await assert.rejects(
    context.runtime.internalService.getOrganization(platformActor, 'org_missing', {
      request_id: 'req-missing',
      method: 'GET',
      path: '/internal/organizations',
      query: {},
      ip_hash: 'hashed-ip',
      user_agent: 'unit-test',
      referer: null
    }),
    (error) => error.code === 'internal_organization_not_found'
  );

  const deniedActor = await context.runtime.authService.getAuthenticatedActor(
    fixture.ownerRawSessionTokenA
  );
  assert.throws(
    () => context.runtime.internalService.requirePlatformActor(deniedActor),
    (error) => error.code === 'internal_operations_forbidden'
  );

  const auditRows = await context.pool.query(
    `SELECT action, outcome, target_entity_type, target_entity_id
     FROM internal_audit_logs
     ORDER BY created_at ASC, id ASC`,
    []
  );
  assert.deepEqual(
    auditRows.rows.map((row) => row.outcome),
    ['success', 'success', 'success', 'not_found']
  );

  console.log('internal service unit checks passed');
} finally {
  await context.close();
}
