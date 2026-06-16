import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createInternalFixture } from '../helpers/internal-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-admin-internal@example.com'
});

try {
  const fixture = await createInternalFixture(context);

  const search = await fixture.platformAdminAgent.get(
    '/internal/search?q=internal%20fixture&entity_type=organization&sort_by=display_label&sort_direction=asc&page=1&page_size=10'
  );
  const organizations = await fixture.platformAdminAgent.get(
    '/internal/organizations?sort_by=name&sort_direction=asc&page=1&page_size=10'
  );
  const users = await fixture.platformAdminAgent.get(
    '/internal/users?sort_by=email&sort_direction=asc&page=1&page_size=10'
  );
  const subscription = await fixture.platformAdminAgent.get(`/internal/subscriptions/${fixture.subscriptionId}`);

  const golden = {
    search: search.body.results.map((row) => ({
      entity_type: row.entity_type,
      public_id: row.public_id,
      display_label: row.display_label
    })),
    organizations: organizations.body.organizations.map((row) => ({
      organization_id: row.organization_id,
      name: row.name
    })),
    users: users.body.users.map((row) => row.email),
    subscription: {
      subscription_id: subscription.body.subscription.subscription_id,
      organization_id: subscription.body.subscription.organization.id,
      status: subscription.body.subscription.status,
      plan_status: subscription.body.subscription.plan.status
    }
  };

  assert.deepEqual(golden, {
    search: [
      {
        entity_type: 'organization',
        public_id: fixture.organizationA.id,
        display_label: fixture.organizationA.name
      },
      {
        entity_type: 'organization',
        public_id: fixture.organizationB.id,
        display_label: fixture.organizationB.name
      }
    ],
    organizations: [
      {
        organization_id: fixture.organizationA.id,
        name: fixture.organizationA.name
      },
      {
        organization_id: fixture.organizationB.id,
        name: fixture.organizationB.name
      }
    ],
    users: [
      'internal-manager-a@example.com',
      'internal-owner-a@example.com',
      'internal-owner-b@example.com',
      'platform-admin-internal@example.com'
    ],
    subscription: {
      subscription_id: fixture.subscriptionId,
      organization_id: fixture.organizationA.id,
      status: 'trialing',
      plan_status: 'active'
    }
  });

  console.log('internal golden-data checks passed');
} finally {
  await context.close();
}
