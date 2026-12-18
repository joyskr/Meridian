import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent,
  createBrowserAgent,
  addOrganizationMember,
} from '../helpers/membership-scenarios.mjs';
import {
  createTrackedConversionFixture,
  ingestFinalizedConversion,
} from '../helpers/conversion-scenarios.mjs';
import {
  minor,
  decimal,
} from '../../apps/api/dist/modules/publishers/finance.js';
const ctx = await createAuthTestContext({
  RESEND_API_KEY: '',
  PUBLISHER_EMAIL_FROM: '',
});
try {
  assert.equal(decimal(minor('90071992547409.93')), '90071992547409.93');
  assert.equal(decimal(minor('-0.25')), '-0.25');
  await createVerifiedUser(ctx, 'finance-owner@example.test');
  const { agent } = await loginAgent(ctx, 'finance-owner@example.test');
  const { organization } = await createOrganization(agent, 'Finance');
  const f = await createTrackedConversionFixture(ctx, agent);
  const admin = '/publishers/' + f.publisher.id + '/portal',
    email = 'publisher@example.test',
    password = 'PublisherPassword!';
  const invite = (
    await agent.post(admin).send({ action: 'invite', email }).expect(200)
  ).body;
  const portal = createBrowserAgent(ctx);
  await portal
    .post('/publisher/activate')
    .send({ token: new URL(invite.link).hash.slice(1), password })
    .expect(200);
  await portal
    .post('/publisher/login')
    .send({ publisher_id: f.publisher.id, email, password })
    .expect(200);
  const convert = (event) =>
    ingestFinalizedConversion(ctx, {
      advertiserId: f.advertiser.id,
      eventType: 'sale',
      clickId: f.click.id,
      externalEventId: event,
    });
  const earnings = '/publisher/earnings',
    payments = '/publisher/payments';
  const summary = async () => (await portal.get(earnings).expect(200)).body;
  assert.equal((await summary()).balance, '0.00');
  const visible = await convert('visible');
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ postback_percent: 0 })
    .expect(200);
  const hidden = await convert('hidden');
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ postback_percent: 100 })
    .expect(200);
  const sibling = await createTrackedConversionFixture(ctx, agent, {
    advertiserName: 'Other',
    publisherName: 'Sibling',
    offerName: 'Other offer',
    trackingSlug: 'other',
  });
  await ingestFinalizedConversion(ctx, {
    advertiserId: sibling.advertiser.id,
    eventType: 'sale',
    clickId: sibling.click.id,
    externalEventId: 'sibling',
  });
  assert.equal((await summary()).original_earnings, '4.00');
  assert.equal((await summary()).awaiting_approval, '4.00');
  const batch = (await agent.post('/payout-batches').expect(201)).body.batch;
  const path = '/payout-batches/' + batch.id;
  const item = batch.payouts.find((r) => r.conversion_id === visible.id);
  assert.equal(
    (await portal.get(payments)).body.payments[0].conversion_count,
    1
  );
  assert.equal(
    (await portal.get(payments + '/' + batch.id)).body.lines.length,
    1
  );
  const body = {
    payment_date: new Date().toISOString().slice(0, 10),
    reference: 'bank-only-private-reference',
  };
  await agent
    .post(path + '/confirm-payment')
    .send(body)
    .expect(422);
  await agent.post(path + '/approve').expect(200);
  const adjust = async (type, amount) =>
    agent
      .post('/payout-adjustments')
      .send({
        payout_id: item.id,
        adjustment_type: type,
        adjustment_amount: amount,
        reason: 'Private agency reconciliation reason',
      })
      .expect(201);
  await adjust('positive', '0.25');
  assert.equal((await summary()).awaiting_payment, '4.25');
  assert.equal((await summary()).adjustments, '0.25');
  await agent.post(path + '/export').expect(200);
  await agent.post(path + '/reconcile').expect(200);
  assert.equal((await summary()).confirmed_payments, '0.00');
  await agent
    .post(path + '/confirm-payment')
    .send({ ...body, payment_date: '2999-01-01' })
    .expect(400);
  await addOrganizationMember(ctx, {
    organizationId: organization.id,
    email: 'finance-manager@example.test',
    role: 'manager',
  });
  const { agent: manager } = await loginAgent(
    ctx,
    'finance-manager@example.test'
  );
  await manager
    .post('/organizations/select-active')
    .send({ organization_id: organization.id });
  await manager
    .post(path + '/confirm-payment')
    .send(body)
    .expect(403);
  await manager.get(path + '/payment-confirmation').expect(403);
  await portal
    .post(path + '/confirm-payment')
    .send(body)
    .expect(401);
  const confirmation = (
    await agent
      .post(path + '/confirm-payment')
      .send(body)
      .expect(200)
  ).body.confirmation;
  assert.equal(confirmation.amount, '12.25');
  const duplicate = (
    await agent
      .post(path + '/confirm-payment')
      .send({ ...body, reference: 'replacement' })
      .expect(200)
  ).body.confirmation;
  assert.equal(duplicate.id, confirmation.id);
  assert.equal(duplicate.reference, body.reference);
  assert.equal((await summary()).confirmed_payments, '4.25');
  assert.equal((await summary()).balance, '0.00');
  assert.equal(
    (await portal.get(payments)).body.payments[0].confirmed_amount,
    '4.25'
  );
  assert.equal(
    (await portal.get(payments + '?status=reconciled')).body.payments.length,
    0
  );
  assert.equal(
    (await portal.get(payments + '?status=confirmed')).body.payments.length,
    1
  );
  await adjust('negative', '0.50');
  let totals = await summary();
  assert.equal(totals.confirmed_payments, '4.25');
  assert.equal(totals.net_earnings, '3.75');
  assert.equal(totals.later_adjustments, '-0.50');
  assert.equal(totals.balance, '-0.50');
  const csv = await portal
    .get(payments + '/' + batch.id + '?format=csv')
    .expect(200);
  assert.ok(csv.text.includes(visible.id));
  for (const secret of [
    hidden.id,
    sibling.click.id,
    'bank-only-private-reference',
    'Private agency reconciliation reason',
    'advertiser',
    'membership',
  ])
    assert.ok(!csv.text.includes(secret), secret);
  assert.match(csv.text, /"4.25"/);
  assert.match(csv.text, /"-0.50"/);
  const data = (await portal.get(payments + '/' + batch.id)).body;
  assert.equal(data.lines[0].balance, '-0.50');
  assert.ok(!JSON.stringify(data).includes('reference'));
  await portal.get(payments + '/unknown').expect(404);
  await portal.get(payments + '?format=csv').expect(400);
  await agent.post('/payout-batches').expect(422);
  const newConversion = await convert('second');
  assert.equal((await summary()).awaiting_approval, '4.00');
  const second = (await agent.post('/payout-batches').expect(201)).body.batch;
  await agent.delete('/payout-batches/' + second.id).expect(204);
  assert.equal((await portal.get(payments)).body.payments.length, 1);
  assert.equal((await summary()).awaiting_approval, '4.00');
  await agent
    .post(admin)
    .send({
      action: 'permissions',
      conversions: true,
      earnings: true,
      payments: false,
    })
    .expect(200);
  await portal.get(earnings).expect(403);
  await portal.get(payments + '/' + batch.id + '?format=csv').expect(403);
  await agent
    .post(admin)
    .send({
      action: 'permissions',
      conversions: true,
      earnings: true,
      payments: true,
      export_reports: false,
    })
    .expect(200);
  await portal.get(payments + '/' + batch.id).expect(200);
  await portal.get(payments + '/' + batch.id + '?format=csv').expect(403);
  await agent
    .post(admin)
    .send({ action: 'permissions', conversions: false, earnings: true })
    .expect(200);
  await portal.get(earnings).expect(403);
  await agent
    .post(admin)
    .send({ action: 'permissions', conversions: true, earnings: false })
    .expect(200);
  await portal.get(payments).expect(403);
  await agent
    .post(admin)
    .send({
      action: 'permissions',
      conversions: true,
      earnings: true,
      export_reports: true,
    })
    .expect(200);
  await createOrganization(agent, 'Other agency');
  await agent.get(path + '/payment-confirmation').expect(404);
  await agent
    .post(path + '/confirm-payment')
    .send(body)
    .expect(404);
  const other = await createTrackedConversionFixture(ctx, agent);
  await ingestFinalizedConversion(ctx, {
    advertiserId: other.advertiser.id,
    eventType: 'sale',
    clickId: other.click.id,
    externalEventId: 'other',
  });
  const otherBatch = (await agent.post('/payout-batches')).body.batch;
  await portal.get(payments + '/' + otherBatch.id).expect(404);
  await portal.get(payments + '/' + otherBatch.id + '?format=csv').expect(404);
  assert.equal((await summary()).confirmed_payments, '4.25');
  await request(ctx.app).get(earnings).expect(401);
  const otherPath = '/payout-batches/' + otherBatch.id;
  await agent.post(otherPath + '/approve').expect(200);
  await agent.post(otherPath + '/export').expect(200);
  await agent.post(otherPath + '/reconcile').expect(200);
  const otherPayout = otherBatch.payouts[0];
  await agent
    .post('/payout-adjustments')
    .send({
      payout_id: otherPayout.id,
      adjustment_type: 'negative',
      adjustment_amount: '5.00',
      reason: 'Test negative payable',
    })
    .expect(201);
  await agent
    .post(otherPath + '/confirm-payment')
    .send(body)
    .expect(422);
  assert.equal(
    (await agent.get(otherPath + '/payment-confirmation')).body.confirmation,
    null
  );
  await agent
    .post('/payout-adjustments')
    .send({
      payout_id: otherPayout.id,
      adjustment_type: 'positive',
      adjustment_amount: '2.00',
      reason: 'Test correction',
    })
    .expect(201);
  assert.equal(
    (
      await agent
        .post(otherPath + '/confirm-payment')
        .send(body)
        .expect(200)
    ).body.confirmation.amount,
    '1.00'
  );
  await agent
    .post('/organizations/select-active')
    .send({ organization_id: organization.id })
    .expect(200);
  const extra = [];
  for (let i = 0; i < 26; i++) extra.push(await convert('page-' + i));
  const paged = (await agent.post('/payout-batches').expect(201)).body.batch;
  const firstPage = (await portal.get(payments + '/' + paged.id).expect(200))
    .body;
  const nextPage = (
    await portal.get(payments + '/' + paged.id + '?page=1').expect(200)
  ).body;
  assert.equal(firstPage.lines.length, 25);
  assert.equal(firstPage.more, true);
  assert.equal(nextPage.lines.length, 2);
  assert.equal(nextPage.more, false);
  assert.equal(firstPage.payment.conversion_count, 27);
  assert.equal(nextPage.payment.net_amount, '108.00');
  const full = await portal
    .get(payments + '/' + paged.id + '?format=csv')
    .expect(200);
  for (const c of extra) assert.ok(full.text.includes(c.id));
  assert.ok(full.text.includes(newConversion.id));
  assert.ok(!full.text.includes(hidden.id));
  console.log('Publisher finance checks passed');
} finally {
  await ctx.close();
}
