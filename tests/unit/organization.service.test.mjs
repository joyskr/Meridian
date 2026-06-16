import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';

const context = await createAuthTestContext();

try {
  const signUp = await context.runtime.authService.signUp('owner@example.com', 'Password123!');
  await context.runtime.authService.verifyEmail(signUp.rawChallengeToken);
  const login = await context.runtime.authService.login('owner@example.com', 'Password123!');
  const actor = await context.runtime.authService.getAuthenticatedActor(login.rawSessionToken);

  const created = await context.runtime.organizationService.createOrganization(actor, ' Meridian Alpha ');
  assert.equal(created.organization.name, 'Meridian Alpha');
  assert.equal(created.membership.role, 'owner');

  const bootstrapSubscription = await context.pool.query(
    `SELECT id, plan_id, status, trial_starts_at, trial_ends_at
     FROM subscriptions
     WHERE organization_id = $1
     LIMIT 1`,
    [created.organization.id]
  );
  assert.equal(bootstrapSubscription.rows.length, 1);
  assert.equal(bootstrapSubscription.rows[0].plan_id, 'pln_agency_starter');
  assert.equal(bootstrapSubscription.rows[0].status, 'trialing');
  assert.ok(bootstrapSubscription.rows[0].trial_starts_at);
  assert.ok(bootstrapSubscription.rows[0].trial_ends_at);

  const bootstrapAuditRows = await context.pool.query(
    `SELECT action, details
     FROM audit_logs
     WHERE organization_id = $1
       AND entity_type = 'subscription'
     ORDER BY created_at ASC, id ASC`,
    [created.organization.id]
  );
  assert.equal(bootstrapAuditRows.rows.length, 3);
  assert.ok(
    bootstrapAuditRows.rows.some((row) => row.action === 'billing_plan_assignment_changed')
  );
  assert.ok(
    bootstrapAuditRows.rows.some((row) => row.action === 'billing_subscription_trialing')
  );
  assert.ok(
    bootstrapAuditRows.rows.some((row) => row.action === 'billing_trial_window_changed')
  );
  assert.equal(
    bootstrapAuditRows.rows.every(
      (row) => JSON.parse(row.details).metadata.source === 'organization_bootstrap'
    ),
    true
  );

  const currentActor = await context.runtime.authService.getAuthenticatedActor(login.rawSessionToken);
  const current = await context.runtime.organizationService.getCurrentOrganization(currentActor);
  assert.equal(current.organization?.id, created.organization.id);

  const secondActor = await context.runtime.authService.getAuthenticatedActor(login.rawSessionToken);
  const createdSecond = await context.runtime.organizationService.createOrganization(secondActor, 'Meridian Beta');

  const listedActor = await context.runtime.authService.getAuthenticatedActor(login.rawSessionToken);
  const listed = await context.runtime.organizationService.listOrganizations(listedActor);
  assert.equal(listed.organizations.length, 2);
  assert.equal(listed.organizations[0].organization.id, createdSecond.organization.id);
  assert.equal(listed.organizations[0].current, true);

  const selectActor = await context.runtime.authService.getAuthenticatedActor(login.rawSessionToken);
  const selected = await context.runtime.organizationService.selectActiveOrganization(
    selectActor,
    created.organization.id
  );
  assert.equal(selected.organization.id, created.organization.id);

  console.log('organization service unit checks passed');
} finally {
  await context.close();
}
