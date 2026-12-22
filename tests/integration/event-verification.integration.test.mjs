import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createVerifiedUser,
  loginAgent,
  createOrganization,
  createBrowserAgent,
  addOrganizationMember,
} from '../helpers/membership-scenarios.mjs';
import { createTrackedConversionFixture } from '../helpers/conversion-scenarios.mjs';
const ctx = await createAuthTestContext({
  RESEND_API_KEY: '',
  PUBLISHER_EMAIL_FROM: '',
});
try {
  await createVerifiedUser(ctx, 'verify@example.test');
  const { agent } = await loginAgent(ctx, 'verify@example.test');
  const { organization } = await createOrganization(agent, 'Verification');
  const f = await createTrackedConversionFixture(ctx, agent, {
    redirectUrl: 'https://shop.example/?id={click_id}',
    eventDefinitions: [
      { event_code: 'sale', event_name: 'Sale', advertiser_payout: '10.00' },
      { event_code: 'play', event_name: 'Play', advertiser_payout: '1.00' },
    ],
  });
  const master = (await agent.get('/fraud/settings')).body;
  await agent
    .patch('/fraud/settings')
    .send({
      version: master.version,
      settings: { ...master.settings, min_latency_seconds: 0 },
    })
    .expect(200);
  const rules = '/verification/offers/' + f.offer.id,
    base = '/verification/advertisers/' + f.advertiser.id;
  await agent
    .patch(rules)
    .send({ version: 0, events: [{ event_type: 'unknown', kind: 'event' }] })
    .expect(400);
  await agent
    .patch(rules)
    .send({
      version: 0,
      events: [
        { event_type: 'sale', kind: 'transaction', min_amount: '20.00' },
        { event_type: 'play', kind: 'video', min_completion_percent: 90 },
      ],
    })
    .expect(200);
  await agent.patch(rules).send({ version: 0, events: [] }).expect(409);
  ctx.runtime.integrations.lookup = async () => '8.8.8.8';
  await agent
    .post('/integrations/publishers/' + f.publisher.id)
    .send({
      action: 'save',
      callback_url: 'https://partner.example/?id={conversion_id}',
      method: 'GET',
    })
    .expect(200);
  const invite = (
      await agent
        .post('/publishers/' + f.publisher.id + '/portal')
        .send({ action: 'invite', email: 'pub@verify.test' })
    ).body,
    pub = createBrowserAgent(ctx);
  await pub
    .post('/publisher/activate')
    .send({
      token: new URL(invite.link).hash.slice(1),
      password: 'PublisherPassword!',
    })
    .expect(200);
  await pub
    .post('/publisher/login')
    .send({
      publisher_id: f.publisher.id,
      email: 'pub@verify.test',
      password: 'PublisherPassword!',
    })
    .expect(200);
  const send = (event, extra = {}) =>
    request(ctx.app)
      .post('/conversions/ingest')
      .set('X-API-Key', f.key)
      .send({
        advertiser_id: f.advertiser.id,
        event_type: 'sale',
        external_event_id: event,
        click_id: f.click.id,
        transaction_amount: '25.00',
        currency: 'USD',
        ...extra,
      });
  const row = async (id) =>
    (await agent.get('/conversion-management?q=' + id)).body.conversions[0];
  const visible = async (id) =>
    (await pub.get('/publisher/conversions')).body.conversions.some(
      (c) => c.id === id
    );
  const receipt = (external_event_id, extra = {}) => ({
    external_event_id,
    event_type: 'sale',
    click_id: f.click.id,
    decision: 'approved',
    transaction_amount: '25.00',
    currency: 'USD',
    ...extra,
  });
  const upload = (records) =>
    agent
      .post(base + '/import')
      .send({ reference: 'Advertiser ledger test', records });
  await send('boolean-duration', {
    event_type: 'play',
    play_seconds: true,
    video_seconds: 100,
  }).expect(400);
  await send('null-duration', {
    event_type: 'play',
    play_seconds: null,
    video_seconds: 100,
  }).expect(400);
  await send('invalid-duration', {
    event_type: 'play',
    play_seconds: 101,
    video_seconds: 100,
  }).expect(400);
  const pending = (await send('pending').expect(202)).body.conversion;
  assert.equal((await row(pending.id)).verification_state, 'pending');
  assert.equal(
    (await agent.get('/conversion-management?verification=pending')).body
      .conversions.length,
    1
  );
  assert.equal(await visible(pending.id), false);
  assert.equal(
    (await agent.post('/payout-batches/preview')).body.preview.payout_count,
    0
  );
  await upload([receipt('pending')]).expect(200);
  assert.equal((await row(pending.id)).verification_state, 'verified');
  assert.equal(await visible(pending.id), true);
  assert.equal(
    (
      await ctx.pool.query(
        'SELECT state FROM publisher_callbacks WHERE conversion_id=$1',
        [pending.id]
      )
    ).rows[0].state,
    'pending'
  );
  const duplicate = await upload([receipt('pending')]).expect(200);
  assert.equal(duplicate.body.imported, 0);
  assert.equal(duplicate.body.duplicates, 1);
  await upload([receipt('pending', { transaction_amount: '26.00' })]).expect(
    400
  );
  const mismatch = (await send('wrong-value').expect(202)).body.conversion;
  await upload([
    receipt('wrong-value', { transaction_amount: '24.00' }),
  ]).expect(200);
  assert.equal((await row(mismatch.id)).verification_state, 'mismatch');
  assert.equal(await visible(mismatch.id), false);
  const retry = await send('wrong-value', {
    transaction_amount: '24.00',
  }).expect(200);
  assert.equal(retry.body.conversion.id, mismatch.id);
  assert.equal(
    (await row(mismatch.id)).verification_payload.transaction_amount,
    '25.00'
  );
  const rejected = (await send('rejected').expect(202)).body.conversion;
  await upload([receipt('rejected', { decision: 'rejected' })]).expect(200);
  assert.equal((await row(rejected.id)).verification_state, 'rejected');
  const early = (await upload([receipt('early')]).expect(200)).body;
  assert.equal(early.imported, 1);
  const good = (await send('early').expect(202)).body.conversion;
  assert.equal((await row(good.id)).verification_state, 'verified');
  const video = (
    await send('video', {
      event_type: 'play',
      play_seconds: 95,
      video_seconds: 100,
      transaction_amount: undefined,
      currency: undefined,
    }).expect(202)
  ).body.conversion;
  await upload([
    receipt('video', {
      event_type: 'play',
      transaction_amount: null,
      play_seconds: 95,
      video_seconds: 100,
    }),
  ]).expect(200);
  assert.equal((await row(video.id)).verification_state, 'verified');
  const goal = (
    await request(ctx.app)
      .get('/goal')
      .set('X-API-Key', f.key)
      .query({
        advertiser_id: f.advertiser.id,
        event_type: 'play',
        external_event_id: 'query-video',
        click_id: f.click.id,
        play_seconds: '95',
        video_seconds: '100',
      })
      .expect(202)
  ).body.conversion;
  assert.equal((await row(goal.id)).verification_payload.play_seconds, 95);
  const badVideo = (
    await send('short-video', {
      event_type: 'play',
      play_seconds: 20,
      video_seconds: 100,
      transaction_amount: undefined,
    }).expect(202)
  ).body.conversion;
  await upload([
    receipt('short-video', {
      event_type: 'play',
      transaction_amount: null,
      play_seconds: 20,
      video_seconds: 100,
    }),
  ]).expect(200);
  assert.equal((await row(badVideo.id)).verification_state, 'mismatch');
  const bot = await request(ctx.app)
      .get(f.assignment.tracking_link.tracking_path)
      .set('User-Agent', 'ExampleBot/1.0')
      .expect(302),
    botClick = new URL(bot.headers.location).searchParams.get('id');
  await upload([receipt('bot', { click_id: botClick })]).expect(200);
  const held = (await send('bot', { click_id: botClick }).expect(202)).body
    .conversion;
  assert.equal((await row(held.id)).verification_state, 'verified');
  assert.equal(await visible(held.id), false);
  assert.equal(
    (
      await ctx.pool.query(
        'SELECT conversion_id FROM publisher_callbacks WHERE conversion_id=$1',
        [held.id]
      )
    ).rows.length,
    0
  );
  const noRecord = (await send('no-record', { click_id: botClick }).expect(202))
    .body.conversion;
  await agent
    .post('/traffic-reviews/' + noRecord.id)
    .send({ state: 'released', note: 'Fraud reviewed only' })
    .expect(200);
  await agent
    .post('/conversion-management/decisions')
    .send({
      items: [
        { id: noRecord.id, decision: 'approved', reason: 'Business reviewed' },
      ],
    })
    .expect(200);
  assert.equal(await visible(noRecord.id), false);
  const snapshot = (await row(noRecord.id)).verification_requirement;
  await agent.patch(rules).send({ version: 1, events: [] }).expect(200);
  await agent.post('/conversions/' + noRecord.id + '/reprocess').expect(200);
  assert.deepEqual((await row(noRecord.id)).verification_requirement, snapshot);
  assert.equal((await row(noRecord.id)).verification_state, 'pending');
  const count = Number(
    (await ctx.pool.query('SELECT COUNT(*) AS count FROM advertiser_receipts'))
      .rows[0].count
  );
  await upload([
    receipt('new-valid'),
    receipt('bad', { click_id: 'not-own-click' }),
  ]).expect(400);
  assert.equal(
    Number(
      (
        await ctx.pool.query(
          'SELECT COUNT(*) AS count FROM advertiser_receipts'
        )
      ).rows[0].count
    ),
    count
  );
  const preview = (
    await agent
      .post(base + '/preview')
      .send({
        reference: 'Duplicate',
        records: [receipt('same'), receipt('same')],
      })
      .expect(200)
  ).body;
  assert.equal(preview.valid, false);
  await addOrganizationMember(ctx, {
    organizationId: organization.id,
    email: 'manager@verify.test',
    role: 'manager',
  });
  const { agent: reader } = await loginAgent(ctx, 'manager@verify.test');
  await reader
    .post('/organizations/select-active')
    .send({ organization_id: organization.id });
  await reader.get(base).expect(200);
  await reader
    .post(base + '/import')
    .send({ reference: 'Denied', records: [receipt('denied')] })
    .expect(403);
  await createOrganization(agent, 'Other');
  await agent.get(base).expect(404);
  await agent.get(rules).expect(404);
  console.log(
    'Transaction/video receipts, immutable claims, verification gates and isolation passed'
  );
} finally {
  await ctx.close();
}
