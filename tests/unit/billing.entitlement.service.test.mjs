import assert from 'node:assert/strict';
import { AppError } from '../../apps/api/dist/platform/http/shared-error.js';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-owner-billing-entitlement-unit@example.com'
});

try {
  await createVerifiedUser(context, 'platform-owner-billing-entitlement-unit@example.com');
  const { agent } = await loginAgent(context, 'platform-owner-billing-entitlement-unit@example.com');

  const activeOrganization = await createOrganization(agent, 'Billing Entitlement Active Agency');
  const activeActor = await resolveOrganizationActor(
    context,
    activeOrganization.organization.id,
    'platform-owner-billing-entitlement-unit@example.com'
  );

  const activeEntitlements = await context.runtime.billingService.getEntitlements(activeActor);
  assert.equal(activeEntitlements.entitlements.subscription_status, 'trialing');
  assert.equal(activeEntitlements.entitlements.access_active, true);
  assert.equal(activeEntitlements.entitlements.blocking_reason, null);
  assert.deepEqual(activeEntitlements.entitlements.features, []);
  await context.runtime.billingService.requireOrganizationWriteAccess(activeActor);

  await assert.rejects(
    () =>
      context.runtime.billingService.requireOrganizationFeatureAccess(
        activeActor,
        'advanced_reporting'
      ),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'billing_feature_not_entitled');
      return true;
    }
  );

  const trialingOrganization = await createOrganization(agent, 'Billing Entitlement Trialing Agency');
  const trialingActor = await resolveOrganizationActor(
    context,
    trialingOrganization.organization.id,
    'platform-owner-billing-entitlement-unit@example.com'
  );
  await context.runtime.billingService.updateSubscription(trialingActor, {
    status: 'trialing',
    trialStartsAt: '2099-01-01T00:00:00Z',
    trialEndsAt: '2099-01-31T00:00:00Z'
  });
  await context.runtime.billingService.requireOrganizationWriteAccess(trialingActor);

  const endedTrialOrganization = await createOrganization(agent, 'Billing Entitlement Ended Trial Agency');
  const endedTrialActor = await resolveOrganizationActor(
    context,
    endedTrialOrganization.organization.id,
    'platform-owner-billing-entitlement-unit@example.com'
  );
  await context.runtime.billingService.updateSubscription(endedTrialActor, {
    status: 'trialing',
    trialStartsAt: '2000-01-01T00:00:00Z',
    trialEndsAt: '2000-01-31T00:00:00Z'
  });
  await assert.rejects(
    () => context.runtime.billingService.requireOrganizationWriteAccess(endedTrialActor),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'billing_trial_ended');
      return true;
    }
  );

  const suspendedOrganization = await createOrganization(agent, 'Billing Entitlement Suspended Agency');
  const suspendedActor = await resolveOrganizationActor(
    context,
    suspendedOrganization.organization.id,
    'platform-owner-billing-entitlement-unit@example.com'
  );
  await context.runtime.billingService.updateSubscription(suspendedActor, {
    status: 'suspended'
  });
  await assert.rejects(
    () => context.runtime.billingService.requireOrganizationWriteAccess(suspendedActor),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'billing_subscription_suspended');
      return true;
    }
  );

  const cancelledFutureOrganization = await createOrganization(
    agent,
    'Billing Entitlement Cancelled Future Agency'
  );
  const cancelledFutureActor = await resolveOrganizationActor(
    context,
    cancelledFutureOrganization.organization.id,
    'platform-owner-billing-entitlement-unit@example.com'
  );
  await context.runtime.billingService.updateSubscription(cancelledFutureActor, {
    status: 'active',
    currentPeriodStartsAt: '2099-02-01T00:00:00Z',
    currentPeriodEndsAt: '2099-02-28T00:00:00Z'
  });
  await context.runtime.billingService.updateSubscription(cancelledFutureActor, {
    status: 'cancelled',
    currentPeriodEndsAt: '2099-02-10T00:00:00Z'
  });
  await context.runtime.billingService.requireOrganizationWriteAccess(cancelledFutureActor);

  const cancelledPastOrganization = await createOrganization(
    agent,
    'Billing Entitlement Cancelled Past Agency'
  );
  const cancelledPastActor = await resolveOrganizationActor(
    context,
    cancelledPastOrganization.organization.id,
    'platform-owner-billing-entitlement-unit@example.com'
  );
  await context.runtime.billingService.updateSubscription(cancelledPastActor, {
    status: 'active',
    currentPeriodStartsAt: '2000-02-01T00:00:00Z',
    currentPeriodEndsAt: '2000-02-28T00:00:00Z'
  });
  await context.runtime.billingService.updateSubscription(cancelledPastActor, {
    status: 'cancelled',
    currentPeriodEndsAt: '2000-02-10T00:00:00Z'
  });
  await assert.rejects(
    () => context.runtime.billingService.requireOrganizationWriteAccess(cancelledPastActor),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'billing_subscription_cancelled');
      return true;
    }
  );

  const expiredOrganization = await createOrganization(agent, 'Billing Entitlement Expired Agency');
  const expiredActor = await resolveOrganizationActor(
    context,
    expiredOrganization.organization.id,
    'platform-owner-billing-entitlement-unit@example.com'
  );
  await context.runtime.billingService.updateSubscription(expiredActor, {
    status: 'expired'
  });
  await assert.rejects(
    () => context.runtime.billingService.requireOrganizationWriteAccess(expiredActor),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'billing_subscription_expired');
      return true;
    }
  );

  const legacyOrganization = await createOrganization(agent, 'Billing Entitlement Legacy Agency');
  const legacyActor = await resolveOrganizationActor(
    context,
    legacyOrganization.organization.id,
    'platform-owner-billing-entitlement-unit@example.com'
  );
  await context.pool.query('DELETE FROM subscriptions WHERE organization_id = $1', [
    legacyOrganization.organization.id
  ]);

  const legacyEntitlements = await context.runtime.billingService.getEntitlements(legacyActor);
  assert.equal(legacyEntitlements.entitlements.subscription_status, null);
  assert.equal(legacyEntitlements.entitlements.access_active, false);
  assert.equal(legacyEntitlements.entitlements.blocking_reason, 'no_subscription');
  assert.equal(legacyEntitlements.entitlements.subscription_id, null);
  assert.equal(legacyEntitlements.entitlements.plan, null);

  await assert.rejects(
    () => context.runtime.billingService.requireOrganizationWriteAccess(legacyActor),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'billing_no_subscription');
      return true;
    }
  );

  console.log('billing entitlement unit checks passed');
} finally {
  await context.close();
}

async function resolveOrganizationActor(context, organizationId, email) {
  const result = await context.pool.query(
    `SELECT memberships.id AS membership_id, memberships.role, users.id AS user_id, users.email
     FROM memberships
     INNER JOIN users ON users.id = memberships.user_id
     WHERE memberships.organization_id = $1
       AND users.email = $2
     LIMIT 1`,
    [organizationId, email]
  );

  return {
    organizationId,
    sessionId: `sess-${organizationId}`,
    user: {
      id: result.rows[0].user_id,
      email: result.rows[0].email
    },
    membership: {
      id: result.rows[0].membership_id,
      role: result.rows[0].role,
      status: 'active'
    }
  };
}
