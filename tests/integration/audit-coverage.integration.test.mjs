import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createTrackedConversionFixture,
  ingestFinalizedConversion
} from '../helpers/conversion-scenarios.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-audit-coverage@example.com');
  const { agent } = await loginAgent(context, 'owner-audit-coverage@example.com');
  await createOrganization(agent, 'Audit Coverage Agency');

  const fixture = await createTrackedConversionFixture(context, agent, {
    advertiserName: 'Audit Coverage Advertiser',
    publisherName: 'Audit Coverage Publisher',
    offerName: 'Audit Coverage Offer',
    trackingSlug: 'audit-coverage-offer',
    redirectUrl: 'https://publisher.example/audit-coverage',
    publisherTier: 'tier_2',
    tierSettings: {
      tier_1: 40,
      tier_2: 55,
      tier_3: 70,
      tier_4: 80
    },
    payoutOverrides: [
      {
        event_code: 'sale',
        publisher_payout_amount: '5.00'
      }
    ]
  });

  const publisherUpdate = await agent.patch(`/publishers/${fixture.publisher.id}`).send({
    publisher_tier: 'tier_4',
    publisher_postback_percent: 90
  });
  assert.equal(publisherUpdate.status, 200);

  const offerUpdate = await agent.patch(`/offers/${fixture.offer.id}`).send({
    event_definitions: [
      {
        event_code: 'sale',
        event_name: 'Sale',
        advertiser_payout: '12.00'
      }
    ]
  });
  assert.equal(offerUpdate.status, 200);

  const assignmentUpdate = await agent.patch(`/offer-assignments/${fixture.assignment.id}`).send({
    postback_percent: 90,
    payout_overrides: [
      {
        event_code: 'sale',
        publisher_payout_amount: '6.00'
      }
    ]
  });
  assert.equal(assignmentUpdate.status, 200);

  const conversion = await ingestFinalizedConversion(context, {
    advertiserId: fixture.advertiser.id,
    eventType: 'sale',
    externalEventId: 'evt-audit-coverage-1',
    clickId: fixture.click.id
  });
  const batch = await agent.post('/payout-batches');
  assert.equal(batch.status, 201);

  const blockedReprocess = await agent.post(`/conversions/${conversion.id}/reprocess`);
  assert.equal(blockedReprocess.status, 422);

  const auditRows = await context.pool.query(
    `SELECT action, details
     FROM audit_logs
     WHERE action IN (
       'advertiser_create',
       'publisher_create',
       'publisher_update',
       'publisher_tier_settings_update',
       'offer_create',
       'offer_update',
       'offer_activate',
       'offer_assignment_create',
       'offer_assignment_update',
       'conversion_reprocess'
     )
     ORDER BY created_at ASC, id ASC`
  );

  const actions = auditRows.rows.map((row) => row.action);
  assert.ok(actions.includes('advertiser_create'));
  assert.ok(actions.includes('publisher_create'));
  assert.ok(actions.includes('publisher_update'));
  assert.ok(actions.includes('publisher_tier_settings_update'));
  assert.ok(actions.includes('offer_create'));
  assert.ok(actions.includes('offer_update'));
  assert.ok(actions.includes('offer_activate'));
  assert.ok(actions.includes('offer_assignment_create'));
  assert.ok(actions.includes('offer_assignment_update'));
  assert.ok(actions.includes('conversion_reprocess'));

  const publisherUpdateAudit = auditRows.rows
    .filter((row) => row.action === 'publisher_update')
    .map((row) => JSON.parse(row.details))
    .at(-1);
  assert.equal(publisherUpdateAudit.metadata.payout_affecting_change, true);
  assert.equal(publisherUpdateAudit.before.publisher_tier, 'tier_2');
  assert.equal(publisherUpdateAudit.after.publisher_tier, 'tier_4');

  const offerUpdateAudit = auditRows.rows
    .filter((row) => row.action === 'offer_update')
    .map((row) => JSON.parse(row.details))
    .at(-1);
  assert.equal(offerUpdateAudit.metadata.advertiser_event_payout_changed, true);
  assert.equal(Number(offerUpdateAudit.before.event_definitions[0].advertiser_payout), 10);
  assert.equal(Number(offerUpdateAudit.after.event_definitions[0].advertiser_payout), 12);

  const assignmentUpdateAudit = auditRows.rows
    .filter((row) => row.action === 'offer_assignment_update')
    .map((row) => JSON.parse(row.details))
    .at(-1);
  assert.equal(assignmentUpdateAudit.metadata.custom_override_changed, true);
  assert.equal(
    Number(assignmentUpdateAudit.before.payout_overrides[0].publisher_payout_amount),
    5
  );
  assert.equal(
    Number(assignmentUpdateAudit.after.payout_overrides[0].publisher_payout_amount),
    6
  );

  const reprocessAudit = auditRows.rows
    .filter((row) => row.action === 'conversion_reprocess')
    .map((row) => JSON.parse(row.details))
    .at(-1);
  assert.equal(reprocessAudit.failure_reason, 'payout_locked');

  console.log('audit coverage integration checks passed');
} finally {
  await context.close();
}
