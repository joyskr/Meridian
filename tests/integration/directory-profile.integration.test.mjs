import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  addOrganizationMember,
  createOrganization,
  createVerifiedUser,
  loginAgent,
} from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext();
try {
  await createVerifiedUser(context, 'profile-owner@example.test');
  const { agent } = await loginAgent(context, 'profile-owner@example.test');
  const { organization } = await createOrganization(agent, 'First agency');
  const manager = await addOrganizationMember(context, {
    organizationId: organization.id,
    role: 'manager',
    email: 'profile-manager@example.test',
  });
  const { agent: limited } = await loginAgent(context, manager.email);
  await limited
    .post('/organizations/select-active')
    .send({ organization_id: organization.id })
    .expect(200);

  const profile = {
    account_manager_id: manager.membershipId,
    tax_id: 'TEST',
    payment_terms: 'Net 30',
    tags: 'Mobile',
  };
  const created = await agent
    .post('/advertisers')
    .send({ name: 'Brand', profile })
    .expect(201);
  const path = '/advertisers/' + created.body.advertiser.id;
  assert.deepEqual(created.body.advertiser.profile, profile);
  const read = await limited.get(path).expect(200);
  assert.deepEqual(read.body.advertiser.profile, {
    tags: 'Mobile',
    payment_terms: 'Net 30',
  });
  await limited
    .patch(path)
    .send({ profile: { tax_id: null } })
    .expect(403);
  await limited
    .patch(path)
    .send({ profile: { tags: 'Retail' } })
    .expect(200);
  assert.equal((await agent.get(path)).body.advertiser.profile.tax_id, 'TEST');

  await agent
    .post('/publishers')
    .send({ name: 'Media', profile: { minimum_payout: '-1' } })
    .expect(400);
  await agent
    .post('/publishers')
    .send({
      name: 'Media',
      profile: { kyc_status: 'Verified', minimum_payout: '30.00' },
    })
    .expect(201);
  const list = await limited.get('/publishers').expect(200);
  assert.deepEqual(list.body.publishers[0].profile, {
    minimum_payout: '30.00',
  });
  const offer = await agent
    .post('/offers')
    .send({
      name: 'Trial',
      advertiser_id: created.body.advertiser.id,
      event_definitions: [],
      profile: {
        test_offer: 'Yes',
        internal_notes: 'Private',
        attribution_days: '15',
      },
    })
    .expect(201);
  assert.equal(offer.body.offer.status, 'draft');
  assert.equal(
    (await limited.get('/offers')).body.offers[0].profile.internal_notes,
    undefined
  );
  await createOrganization(agent, 'Second agency');
  await agent
    .post('/advertisers')
    .send({ name: 'Wrong tenant', expected_organization_id: organization.id })
    .expect(409);
  await agent
    .post('/advertisers')
    .send({ name: 'Wrong membership', profile })
    .expect(404);
  console.log('Directory profile checks passed');
} finally {
  await context.close();
}
