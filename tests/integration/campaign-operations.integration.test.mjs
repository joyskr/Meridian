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
import { createTrackedConversionFixture } from '../helpers/conversion-scenarios.mjs';
const ctx = await createAuthTestContext({
  RESEND_API_KEY: '',
  PUBLISHER_EMAIL_FROM: '',
});
try {
  await createVerifiedUser(ctx, 'campaign-owner@example.test');
  const { agent } = await loginAgent(ctx, 'campaign-owner@example.test');
  const { organization } = await createOrganization(agent, 'Campaigns');
  const f = await createTrackedConversionFixture(ctx, agent);
  const path = '/campaign-controls/offers/' + f.offer.id,
    assignment = '/campaign-controls/assignments/' + f.assignment.id;
  const adjust = (body) => agent.patch(path).send(body).expect(200);
  const post = (event, extra = {}) =>
    request(ctx.app)
      .post('/conversions/ingest')
      .set('X-API-Key', f.key)
      .send({
        advertiser_id: f.advertiser.id,
        event_type: 'sale',
        external_event_id: event,
        click_id: f.click.id,
        ...extra,
      });
  const invite = (
    await agent
      .post('/publishers/' + f.publisher.id + '/portal')
      .send({ action: 'invite', email: 'pub@example.test' })
  ).body;
  const pub = createBrowserAgent(ctx),
    password = 'PublisherPassword!';
  await pub
    .post('/publisher/activate')
    .send({ token: new URL(invite.link).hash.slice(1), password })
    .expect(200);
  await pub
    .post('/publisher/login')
    .send({ publisher_id: f.publisher.id, email: 'pub@example.test', password })
    .expect(200);
  ctx.runtime.integrations.lookup = async () => '8.8.8.8';
  await agent
    .post('/integrations/publishers/' + f.publisher.id)
    .send({
      action: 'save',
      callback_url: 'https://partner.example/?id={conversion_id}',
      method: 'GET',
    })
    .expect(200);
  await adjust({ require_approval: true, attribution_hours: 24 });
  await adjust({ daily_budget: '20.00' });
  assert.equal((await agent.get(path)).body.settings.require_approval, true);
  const pending = await post('manual').expect(202),
    id = pending.body.conversion.id;
  const listed = (await agent.get('/conversion-management?approval=pending'))
    .body;
  assert.equal(listed.conversions.length, 1);
  assert.equal(listed.conversions[0].id, id);
  assert.equal(
    (await pub.get('/publisher/conversions')).body.conversions.length,
    0
  );
  assert.equal(
    (await pub.get('/publisher/earnings')).body.original_earnings,
    '0.00'
  );
  assert.equal(
    (await ctx.pool.query('SELECT * FROM publisher_callbacks')).rows.length,
    0
  );
  assert.equal(
    (await agent.post('/payout-batches/preview')).body.preview.payout_count,
    0
  );
  const decision = (decision, idToUse = id) =>
    agent.post('/conversion-management/decisions').send({
      items: [{ id: idToUse, decision, reason: 'Advertiser reconciliation' }],
    });
  await decision('approved').expect(200);
  assert.equal(
    (await pub.get('/publisher/conversions')).body.conversions.length,
    1
  );
  assert.equal(
    (await pub.get('/publisher/earnings')).body.original_earnings,
    '4.00'
  );
  assert.equal(
    (await agent.post('/payout-batches/preview')).body.preview.payout_count,
    1
  );
  assert.equal(
    (await ctx.pool.query('SELECT state FROM publisher_callbacks')).rows[0]
      .state,
    'pending'
  );
  await decision('rejected').expect(200);
  assert.equal(
    (await ctx.pool.query('SELECT state FROM publisher_callbacks')).rows[0]
      .state,
    'cancelled'
  );
  assert.equal(
    (await pub.get('/publisher/conversions')).body.conversions.length,
    0
  );
  await decision('approved').expect(200);
  assert.equal(
    (await ctx.pool.query('SELECT state FROM publisher_callbacks')).rows[0]
      .state,
    'pending'
  );
  await post('manual').expect(200);
  const reconcile = (
    await agent
      .post('/conversion-management/reconciliation/preview')
      .send({
        records: [
          {
            advertiser_id: f.advertiser.id,
            external_event_id: 'manual',
            decision: 'approved',
            reason: 'Order verified',
          },
        ],
      })
      .expect(200)
  ).body;
  assert.equal(reconcile.valid, true);
  assert.equal(reconcile.rows[0].id, id);
  const mismatched = await agent
    .post('/conversion-management/reconciliation/preview')
    .send({
      records: [
        {
          id,
          advertiser_id: f.advertiser.id,
          external_event_id: 'wrong-transaction',
          decision: 'approved',
          reason: 'Check references',
        },
      ],
    })
    .expect(200);
  assert.equal(mismatched.body.valid, false);
  assert.equal(
    mismatched.body.rows[0].error,
    'Supplied references do not match the conversion'
  );
  const batch = (await agent.post('/payout-batches')).body.batch;
  await decision('rejected').expect(409);
  await agent.delete('/payout-batches/' + batch.id).expect(204);
  await adjust({ require_approval: false, daily_budget: '10.00' });
  const capped = await post('over-budget').expect(202);
  assert.equal(capped.body.conversion.rejection_reason, 'offer_budget');
  const link = f.assignment.tracking_link.tracking_path;
  await adjust({
    daily_budget: null,
    devices: ['mobile'],
    fallback_url: 'https://fallback.example/',
  });
  const blocked = await request(ctx.app)
    .get(link)
    .set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0)')
    .expect(302);
  assert.equal(blocked.headers.location, 'https://fallback.example/');
  const before = (await agent.get('/tracking/clicks')).body.clicks.length;
  await request(ctx.app)
    .get(link)
    .set('User-Agent', 'Mozilla/5.0 (iPhone; Mobile)')
    .expect(302);
  assert.equal(
    (await agent.get('/tracking/clicks')).body.clicks.length,
    before + 1
  );
  await adjust({ devices: [], countries: ['IN'], fallback_url: null });
  await request(ctx.app).get(link).set('X-Country', 'IN').expect(404);
  await adjust({
    countries: [],
    expires_at: new Date(Date.now() - 60000).toISOString(),
  });
  await request(ctx.app).get(link).expect(404);
  await adjust({ expires_at: null, attribution_hours: 1 });
  await ctx.pool.query('UPDATE clicks SET clicked_at=$1 WHERE id=$2', [
    new Date(Date.now() - 7200000),
    f.click.id,
  ]);
  const expired = await post('expired').expect(202);
  assert.equal(expired.body.conversion.rejection_reason, 'attribution_expired');
  await adjust({ attribution_model: 'last_click', attribution_hours: 24 });
  // Repeated reference across one offer is resolved by the configured model.
  await request(ctx.app)
    .get(link + '?sub1=repeat')
    .expect(302);
  const click1 = (await agent.get('/tracking/clicks')).body.clicks[0].id;
  await ctx.pool.query('UPDATE clicks SET clicked_at=$1 WHERE id=$2', [
    new Date(Date.now() - 60000),
    click1,
  ]);
  await request(ctx.app)
    .get(link + '?sub1=repeat')
    .expect(302);
  const click2 = (await agent.get('/tracking/clicks')).body.clicks[0].id;
  const last = await post('last-click', {
    click_id: undefined,
    sub1: 'repeat',
  }).expect(202);
  assert.equal(last.body.conversion.click_id, click2);
  await adjust({ attribution_model: 'first_click' });
  const firstResult = await post('first-click', {
    click_id: undefined,
    sub1: 'repeat',
  }).expect(202);
  assert.equal(firstResult.body.conversion.click_id, click1);
  await adjust({ attribution_model: 'strict' });
  const ambiguous = await post('ambiguous', {
    click_id: undefined,
    sub1: 'repeat',
  }).expect(202);
  assert.equal(
    ambiguous.body.conversion.rejection_reason,
    'attribution_conflict'
  );
  await agent.patch(assignment).send({ overall_cap: 3 }).expect(200);
  const cap = await post('assignment-cap').expect(202);
  assert.equal(cap.body.conversion.rejection_reason, 'assignment_cap');
  await addOrganizationMember(ctx, {
    organizationId: organization.id,
    email: 'analyst-campaign@example.test',
    role: 'analyst',
  });
  const { agent: analyst } = await loginAgent(
    ctx,
    'analyst-campaign@example.test'
  );
  await analyst
    .post('/organizations/select-active')
    .send({ organization_id: organization.id });
  await analyst.get('/conversion-management').expect(200);
  await analyst
    .post('/conversion-management/decisions')
    .send({ items: [{ id, decision: 'rejected', reason: 'Denied' }] })
    .expect(403);
  await analyst.patch(path).send({ require_approval: false }).expect(403);
  await addOrganizationMember(ctx, {
    organizationId: organization.id,
    email: 'manager-campaign@example.test',
    role: 'manager',
  });
  const { agent: manager } = await loginAgent(
    ctx,
    'manager-campaign@example.test'
  );
  await manager
    .post('/organizations/select-active')
    .send({ organization_id: organization.id });
  await manager.patch(path).send({ require_approval: true }).expect(403);
  await manager.patch(assignment).send({ overall_cap: 3 }).expect(200);

  await createOrganization(agent, 'Other');
  await agent.get(path).expect(404);
  await agent.get('/conversion-management/' + id + '/history').expect(404);
  assert.equal(
    (await agent.get('/conversion-management')).body.conversions.length,
    0
  );
  console.log('Campaign and conversion operations passed');
} finally {
  await ctx.close();
}
