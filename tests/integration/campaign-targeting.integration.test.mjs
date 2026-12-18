import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent,
  createBrowserAgent,
} from '../helpers/membership-scenarios.mjs';
import { createTrackedConversionFixture } from '../helpers/conversion-scenarios.mjs';
import { PayoutRepository } from '../../apps/api/dist/modules/payouts/payout-repository.js';
import {
  CampaignEngine,
  classify,
  verifiedCountry,
} from '../../apps/api/dist/modules/campaigns/engine.js';
const ctx = await createAuthTestContext({
  RESEND_API_KEY: '',
  PUBLISHER_EMAIL_FROM: '',
  TRUSTED_COUNTRY_HEADER: 'X-Verified-Country',
  TRUSTED_PROXY_CIDRS: '127.0.0.0/8,::1/128',
});
try {
  await createVerifiedUser(ctx, 'targets@example.test');
  const { agent } = await loginAgent(ctx, 'targets@example.test');
  const { organization } = await createOrganization(agent, 'Targets');
  const f = await createTrackedConversionFixture(ctx, agent, {
    redirectUrl: 'https://shop.example/?id={click_id}',
  });
  const path = '/campaign-controls/offers/' + f.offer.id;
  const save = (body) => agent.patch(path).send(body).expect(200);
  assert.equal(verifiedCountry(ctx.runtime.config, '203.0.113.1', 'IN'), null);
  assert.equal(verifiedCountry(ctx.runtime.config, '127.0.0.1', 'XX'), null);
  assert.deepEqual(classify('Mozilla/5.0 (iPad) Version/17 Safari/605.1'), {
    device: 'tablet',
    operating_system: 'ios',
    browser: 'safari',
  });
  await save({
    countries: ['IN'],
    devices: ['mobile'],
    operating_systems: ['android'],
    allowed_sources: ['newsletter'],
  });
  const link =
    f.assignment.tracking_link.tracking_path + '?utm_source=newsletter';
  await request(ctx.app)
    .get(link)
    .set('User-Agent', 'Mozilla/5.0 (Linux; Android 14; Mobile) Chrome/125')
    .expect(404);
  const first = await request(ctx.app)
    .get(link)
    .set('X-Verified-Country', 'IN')
    .set('User-Agent', 'Mozilla/5.0 (Linux; Android 14; Mobile) Chrome/125')
    .expect(302);
  const click = new URL(first.headers.location).searchParams.get('id');
  const row = (
    await ctx.pool.query(
      'SELECT device,operating_system,browser,country FROM clicks WHERE id=$1',
      [click]
    )
  ).rows[0];
  assert.deepEqual(row, {
    device: 'mobile',
    operating_system: 'android',
    browser: 'chrome',
    country: 'IN',
  });
  await request(ctx.app)
    .get(link)
    .set('X-Verified-Country', 'US')
    .set('User-Agent', 'Android Mobile Chrome')
    .expect(404);
  const email = 'partner@example.test',
    password = 'PublisherPassword!';
  const invitation = (
    await agent
      .post('/publishers/' + f.publisher.id + '/portal')
      .send({ action: 'invite', email })
  ).body;
  const publisher = createBrowserAgent(ctx);
  await publisher
    .post('/publisher/activate')
    .send({ token: new URL(invitation.link).hash.slice(1), password })
    .expect(200);
  await publisher
    .post('/publisher/login')
    .send({ publisher_id: f.publisher.id, email, password })
    .expect(200);
  const geography = (
    await publisher
      .get('/publisher/reports?group_by=country&country=IN')
      .expect(200)
  ).body;
  assert.equal(geography.rows[0].label, 'IN');
  assert.equal(geography.summary.clicks, 1);
  const device = (
    await publisher
      .get('/publisher/reports?group_by=device&device=mobile')
      .expect(200)
  ).body;
  assert.equal(device.rows[0].label, 'mobile');
  const browser = (
    await publisher
      .get('/publisher/reports?group_by=browser&browser=chrome')
      .expect(200)
  ).body;
  assert.equal(browser.summary.clicks, 1);
  const details = (
    await publisher.get('/publisher/reports?type=clicks&country=IN').expect(200)
  ).body.rows;
  assert.equal(details[0].browser, 'chrome');
  assert.ok(!('request_user_agent' in details[0]));
  await save({
    countries: [],
    devices: [],
    operating_systems: [],
    allowed_sources: [],
  });
  await agent
    .patch('/offers/' + f.offer.id)
    .send({ start_at: new Date(Date.now() + 3600000).toISOString() })
    .expect(200);
  await request(ctx.app).get(link).expect(404);
  await agent
    .patch('/offers/' + f.offer.id)
    .send({ start_at: null, daily_cap: 1 })
    .expect(200);
  const ingest = (event, extra = {}) =>
    request(ctx.app)
      .post('/conversions/ingest')
      .set('X-API-Key', f.key)
      .send({
        advertiser_id: f.advertiser.id,
        event_type: 'sale',
        external_event_id: event,
        click_id: click,
        ...extra,
      });
  const a = (await ingest('A').expect(202)).body.conversion;
  assert.equal(a.status, 'finalized');
  assert.equal(
    (await ingest('capped').expect(202)).body.conversion.rejection_reason,
    'offer_cap'
  );
  const offer = (await publisher.get('/publisher/offers/' + f.assignment.id))
    .body.campaign;
  assert.equal(offer.available, false);
  assert.ok(!('tracking_path' in offer));
  const decision = (id, decision) =>
    agent
      .post('/conversion-management/decisions')
      .send({ items: [{ id, decision, reason: 'Checked' }] });
  await decision(a.id, 'rejected').expect(200);
  const b = (await ingest('B').expect(202)).body.conversion;
  await decision(a.id, 'approved').expect(409);
  await agent
    .patch('/offers/' + f.offer.id)
    .send({ daily_cap: null })
    .expect(200);
  await save({ require_approval: true });
  const c = (await ingest('C').expect(202)).body.conversion;
  const batch = (await agent.post('/payout-batches').expect(201)).body.batch;
  assert.equal(batch.payout_count, 1);
  await agent
    .post('/conversion-management/decisions')
    .send({
      items: [
        { id: c.id, decision: 'approved', reason: 'Check' },
        { id: b.id, decision: 'rejected', reason: 'Check' },
      ],
    })
    .expect(409);
  assert.equal(
    (await agent.get('/conversion-management?q=' + c.id)).body.conversions[0]
      .approval_status,
    'pending'
  );
  const d = (await ingest('D', { idempotency_key: 'idem-D' }).expect(202)).body
    .conversion;
  await ingest('C', { idempotency_key: 'idem-D' }).expect(409);
  await ingest('D', { idempotency_key: 'idem-D' }).expect(200);
  const preview = await agent
    .post('/conversion-management/reconciliation/preview')
    .send({
      records: [
        { id: d.id, decision: 'approved', reason: 'Check' },
        { id: d.id, decision: 'rejected', reason: 'Duplicate' },
      ],
    })
    .expect(200);
  assert.equal(preview.body.valid, false);
  await agent
    .patch('/offers/' + f.offer.id)
    .send({ daily_cap: 2 })
    .expect(200);
  const old = new Date();
  old.setUTCDate(1);
  old.setUTCMonth(old.getUTCMonth() - 1);
  old.setUTCHours(0, 0, 0, 0);
  const engine = new CampaignEngine(ctx.pool),
    campaign = await engine.load(f.assignment.id);
  assert.equal(await engine.capacity(campaign, old, '', '10.00'), null);
  assert.equal(
    await engine.capacity(campaign, new Date(), '', '10.00'),
    'offer_cap'
  );
  // Several rejected conversions must fit together, not just individually.
  await agent.delete('/payout-batches/' + batch.id).expect(204);
  await agent
    .patch('/offers/' + f.offer.id)
    .send({ daily_cap: null })
    .expect(200);
  await decision(b.id, 'rejected').expect(200);
  await decision(c.id, 'rejected').expect(200);
  await decision(d.id, 'rejected').expect(200);
  await agent
    .patch('/offers/' + f.offer.id)
    .send({ daily_cap: 1 })
    .expect(200);
  const bulk = (items) =>
    agent.post('/conversion-management/decisions').send({
      items: items.map(([id, decision]) => ({
        id,
        decision,
        reason: 'Capacity reconciliation',
      })),
    });
  await bulk([
    [a.id, 'approved'],
    [b.id, 'approved'],
  ]).expect(409);
  for (const id of [a.id, b.id])
    assert.equal(
      (await agent.get('/conversion-management?q=' + id)).body.conversions[0]
        .approval_status,
      'rejected'
    );
  // Budget and assignment limits also include other members of the same bulk.
  await agent
    .patch('/offers/' + f.offer.id)
    .send({ daily_cap: null })
    .expect(200);
  await save({ daily_budget: '10.00' });
  await bulk([
    [a.id, 'approved'],
    [b.id, 'approved'],
  ]).expect(409);
  await save({ daily_budget: null });
  await agent
    .patch('/campaign-controls/assignments/' + f.assignment.id)
    .send({ overall_cap: 1 })
    .expect(200);
  await bulk([
    [a.id, 'approved'],
    [b.id, 'approved'],
  ]).expect(409);
  await agent
    .patch('/campaign-controls/assignments/' + f.assignment.id)
    .send({ overall_cap: null })
    .expect(200);
  await agent
    .patch('/advertisers/' + f.advertiser.id)
    .send({ monthly_budget: '10.00' })
    .expect(200);
  await bulk([
    [a.id, 'approved'],
    [b.id, 'approved'],
  ]).expect(409);
  // A matching rejection releases capacity for an approval atomically.
  await decision(b.id, 'approved').expect(200);
  await bulk([
    [a.id, 'approved'],
    [b.id, 'rejected'],
  ]).expect(200);
  assert.equal(
    (await agent.get('/conversion-management?q=' + a.id)).body.conversions[0]
      .approval_status,
    'approved'
  );
  assert.ok((await agent.get(path)).body.denials.length >= 3);
  // A new partner appearing after source locks cannot enter a batch unlocked.
  const repository = new PayoutRepository(ctx.pool);
  const locked = await repository.lockAdvertisers(organization.id);
  const fresh = await createTrackedConversionFixture(ctx, agent, {
    advertiserName: 'Concurrent Advertiser',
    publisherName: 'Concurrent Publisher',
    offerName: 'Concurrent Offer',
    trackingSlug: 'concurrent-offer',
  });
  const freshResult = await request(ctx.app)
    .post('/conversions/ingest')
    .set('X-API-Key', fresh.key)
    .send({
      advertiser_id: fresh.advertiser.id,
      click_id: fresh.click.id,
      event_type: 'sale',
      external_event_id: 'new-partner',
    })
    .expect(202);
  assert.equal(freshResult.body.conversion.status, 'finalized');
  const lockedCandidates = await repository.listEligibleFinalizedConversions(
    organization.id,
    locked
  );
  assert.ok(
    !lockedCandidates.some((row) => row.advertiser_id === fresh.advertiser.id)
  );
  const currentCandidates = await repository.listEligibleFinalizedConversions(
    organization.id
  );
  assert.ok(
    currentCandidates.some((row) => row.advertiser_id === fresh.advertiser.id)
  );
  console.log('Targeting, metadata and atomic decisions passed');
} finally {
  await ctx.close();
}
