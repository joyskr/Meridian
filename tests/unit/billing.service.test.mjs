import assert from 'node:assert/strict';
import { AppError } from '../../apps/api/dist/platform/http/shared-error.js';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  addOrganizationMember,
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-owner-billing-unit@example.com'
});

try {
  await createVerifiedUser(context, 'platform-owner-billing-unit@example.com');
  const { agent } = await loginAgent(context, 'platform-owner-billing-unit@example.com');
  const createdOrganization = await createOrganization(agent, 'Billing Unit Agency');
  const organizationId = createdOrganization.organization.id;

  await addOrganizationMember(context, {
    organizationId,
    email: 'admin-billing-unit@example.com',
    role: 'admin'
  });
  await addOrganizationMember(context, {
    organizationId,
    email: 'manager-billing-unit@example.com',
    role: 'manager'
  });
  await addOrganizationMember(context, {
    organizationId,
    email: 'viewer-billing-unit@example.com',
    role: 'viewer'
  });

  const ownerActor = await resolveOrganizationActor(
    context,
    organizationId,
    'platform-owner-billing-unit@example.com',
    'owner'
  );
  const adminActor = await resolveOrganizationActor(
    context,
    organizationId,
    'admin-billing-unit@example.com',
    'admin'
  );
  const managerActor = await resolveOrganizationActor(
    context,
    organizationId,
    'manager-billing-unit@example.com',
    'manager'
  );

  const plans = await context.runtime.billingService.listPlans(ownerActor);
  assert.equal(plans.plans.length, 3);
  assert.equal(plans.plans.filter((plan) => plan.status === 'active').length, 2);
  assert.equal(plans.plans.filter((plan) => plan.status === 'archived').length, 1);

  const activePlans = plans.plans.filter((plan) => plan.status === 'active');
  const secondActivePlan = activePlans[1] ?? activePlans[0] ?? null;
  assert.ok(secondActivePlan);

  const initialSubscription = await context.runtime.billingService.getSubscription(ownerActor);
  const repeatedBootstrapRead = await context.runtime.billingService.getSubscription(ownerActor);
  assert.ok(initialSubscription.subscription);
  assert.equal(initialSubscription.subscription.id, repeatedBootstrapRead.subscription.id);
  assert.equal(initialSubscription.subscription.plan.id, 'pln_agency_starter');
  assert.equal(initialSubscription.subscription.status, 'trialing');
  assert.ok(initialSubscription.subscription.trial_starts_at);
  assert.ok(initialSubscription.subscription.trial_ends_at);

  const trialEntitlements = await context.runtime.billingService.getEntitlements(ownerActor);
  assert.equal(trialEntitlements.entitlements.access_active, true);
  assert.equal(trialEntitlements.entitlements.blocking_reason, null);
  assert.equal(trialEntitlements.entitlements.subscription_status, 'trialing');

  const bootstrapUsage = await context.runtime.billingService.getUsage(ownerActor);
  assert.equal(bootstrapUsage.usage.subscription_id, initialSubscription.subscription.id);
  assert.equal(bootstrapUsage.usage.plan_id, 'pln_agency_starter');
  assert.equal(bootstrapUsage.usage.metered_billing_enabled, false);
  assert.deepEqual(bootstrapUsage.usage.items, []);

  const subscriptionCount = await context.pool.query(
    'SELECT COUNT(*)::int AS count FROM subscriptions WHERE organization_id = $1',
    [organizationId]
  );
  assert.equal(subscriptionCount.rows[0].count, 1);

  const trialSubscription = await context.runtime.billingService.updateSubscription(ownerActor, {
    planId: secondActivePlan.id,
    status: 'trialing',
    trialStartsAt: '2099-01-01T00:00:00Z',
    trialEndsAt: '2099-01-31T00:00:00Z'
  });
  assert.equal(trialSubscription.subscription.status, 'trialing');
  assert.equal(trialSubscription.subscription.plan.id, secondActivePlan.id);
  const repeatedSubscription = await context.runtime.billingService.getSubscription(ownerActor);
  assert.equal(initialSubscription.subscription.id, repeatedSubscription.subscription.id);
  assert.equal(initialSubscription.subscription.status, 'trialing');

  const adminRead = await context.runtime.billingService.getSubscription(adminActor);
  assert.equal(adminRead.subscription.id, initialSubscription.subscription.id);

  const activeSubscription = await context.runtime.billingService.updateSubscription(ownerActor, {
    status: 'active',
    currentPeriodStartsAt: '2099-02-01T00:00:00Z',
    currentPeriodEndsAt: '2099-02-28T00:00:00Z'
  });
  assert.equal(activeSubscription.subscription.status, 'active');

  const cancelledSubscription = await context.runtime.billingService.updateSubscription(ownerActor, {
    status: 'cancelled',
    currentPeriodEndsAt: '2099-02-10T00:00:00Z'
  });
  assert.equal(cancelledSubscription.subscription.status, 'cancelled');

  const cancelledEntitlements = await context.runtime.billingService.getEntitlements(ownerActor);
  assert.equal(cancelledEntitlements.entitlements.access_active, true);
  assert.equal(cancelledEntitlements.entitlements.blocking_reason, null);

  const expiredSubscription = await context.runtime.billingService.updateSubscription(ownerActor, {
    status: 'expired'
  });
  assert.equal(expiredSubscription.subscription.status, 'expired');

  const expiredEntitlements = await context.runtime.billingService.getEntitlements(ownerActor);
  assert.equal(expiredEntitlements.entitlements.access_active, false);
  assert.equal(expiredEntitlements.entitlements.blocking_reason, 'expired');

  const usage = await context.runtime.billingService.getUsage(ownerActor);
  assert.equal(usage.usage.metered_billing_enabled, false);
  assert.deepEqual(usage.usage.items, []);

  const legacyOrganization = await createOrganization(agent, 'Billing Legacy Missing Subscription Agency');
  const legacyActor = await resolveOrganizationActor(
    context,
    legacyOrganization.organization.id,
    'platform-owner-billing-unit@example.com',
    'owner'
  );
  await context.pool.query('DELETE FROM subscriptions WHERE organization_id = $1', [
    legacyOrganization.organization.id
  ]);

  const legacySubscription = await context.runtime.billingService.getSubscription(legacyActor);
  assert.equal(legacySubscription.subscription, null);

  const legacyEntitlements = await context.runtime.billingService.getEntitlements(legacyActor);
  assert.equal(legacyEntitlements.entitlements.access_active, false);
  assert.equal(legacyEntitlements.entitlements.blocking_reason, 'no_subscription');
  assert.equal(legacyEntitlements.entitlements.subscription_id, null);
  assert.equal(legacyEntitlements.entitlements.plan, null);
  assert.equal(legacyEntitlements.entitlements.subscription_status, null);

  const legacyUsage = await context.runtime.billingService.getUsage(legacyActor);
  assert.equal(legacyUsage.usage.subscription_id, null);
  assert.equal(legacyUsage.usage.plan_id, null);
  assert.equal(legacyUsage.usage.metered_billing_enabled, false);
  assert.deepEqual(legacyUsage.usage.items, []);

  await assert.rejects(
    () => context.runtime.billingService.getSubscription(managerActor),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'billing_read_forbidden');
      return true;
    }
  );

  await assert.rejects(
    () =>
      context.runtime.billingService.updateSubscription(adminActor, {
        status: 'active'
      }),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'billing_mutation_forbidden');
      return true;
    }
  );

  await assert.rejects(
    () =>
      context.runtime.billingService.updateSubscription(legacyActor, {
        status: 'active'
      }),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'billing_subscription_not_found');
      return true;
    }
  );

  await assert.rejects(
    () => context.runtime.billingService.requireOrganizationWriteAccess(legacyActor),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'billing_no_subscription');
      return true;
    }
  );

  const auditRows = await context.pool.query(
    `SELECT action
     FROM audit_logs
     WHERE organization_id = $1
       AND entity_type = 'subscription'
     ORDER BY created_at ASC, id ASC`,
    [organizationId]
  );
  assert.ok(
    auditRows.rows.some((row) => row.action === 'billing_plan_assignment_changed')
  );
  assert.ok(auditRows.rows.some((row) => row.action === 'billing_subscription_trialing'));
  assert.ok(auditRows.rows.some((row) => row.action === 'billing_trial_window_changed'));
  assert.ok(auditRows.rows.some((row) => row.action === 'billing_subscription_cancelled'));
  assert.ok(auditRows.rows.some((row) => row.action === 'billing_subscription_expired'));

  console.log('billing service unit checks passed');
} finally {
  await context.close();
}

async function resolveOrganizationActor(context, organizationId, email, role) {
  const result = await context.pool.query(
    `SELECT memberships.id AS membership_id, users.id AS user_id, users.email
     FROM memberships
     INNER JOIN users ON users.id = memberships.user_id
     WHERE memberships.organization_id = $1
       AND users.email = $2
     LIMIT 1`,
    [organizationId, email]
  );

  return {
    organizationId,
    sessionId: `sess-${role}`,
    user: {
      id: result.rows[0].user_id,
      email: result.rows[0].email
    },
    membership: {
      id: result.rows[0].membership_id,
      role,
      status: 'active'
    }
  };
}
