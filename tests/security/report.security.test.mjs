import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  addOrganizationMember,
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';
import { createReportingFixture } from '../helpers/report-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-report-security@example.com');
  const { agent: ownerAgent } = await loginAgent(context, 'owner-report-security@example.com');
  const organization = await createOrganization(ownerAgent, 'Report Security Agency');

  await addOrganizationMember(context, {
    organizationId: organization.organization.id,
    email: 'manager-report-security@example.com',
    role: 'manager'
  });
  await addOrganizationMember(context, {
    organizationId: organization.organization.id,
    email: 'analyst-report-security@example.com',
    role: 'analyst'
  });
  await addOrganizationMember(context, {
    organizationId: organization.organization.id,
    email: 'viewer-report-security@example.com',
    role: 'viewer'
  });

  await createReportingFixture(context, ownerAgent);

  const { agent: managerAgent } = await loginAgent(context, 'manager-report-security@example.com');
  await managerAgent.post('/organizations/select-active').send({
    organization_id: organization.organization.id
  });
  const managerRead = await managerAgent.get(
    '/reports/traffic?bucket=month&dimension=publisher&sort_by=click_count&sort_direction=desc&page=1&page_size=10'
  );
  assert.equal(managerRead.status, 200);

  const { agent: analystAgent } = await loginAgent(context, 'analyst-report-security@example.com');
  await analystAgent.post('/organizations/select-active').send({
    organization_id: organization.organization.id
  });
  const analystRead = await analystAgent.get(
    '/reports/financial?bucket=day&dimension=advertiser&sort_by=effective_publisher_payout_total&sort_direction=desc&page=1&page_size=10'
  );
  assert.equal(analystRead.status, 200);

  const { agent: viewerAgent } = await loginAgent(context, 'viewer-report-security@example.com');
  await viewerAgent.post('/organizations/select-active').send({
    organization_id: organization.organization.id
  });
  const viewerTraffic = await viewerAgent.get(
    '/reports/traffic?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=offer&sort_by=click_count&sort_direction=asc&page=1&page_size=10'
  );
  assert.equal(viewerTraffic.status, 403);
  assert.equal(viewerTraffic.body.error.code, 'report_read_forbidden');

  await createVerifiedUser(context, 'owner-report-security-b@example.com');
  const { agent: otherOwnerAgent } = await loginAgent(context, 'owner-report-security-b@example.com');
  const organizationB = await createOrganization(otherOwnerAgent, 'Report Security Agency B');
  await otherOwnerAgent.post('/organizations/select-active').send({
    organization_id: organizationB.organization.id
  });

  const crossTenantTraffic = await otherOwnerAgent.get(
    '/reports/traffic?start_date=2026-01-01&end_date=2026-02-28&bucket=day&dimension=offer&sort_by=click_count&sort_direction=asc&page=1&page_size=10'
  );
  assert.equal(crossTenantTraffic.status, 200);
  assert.deepEqual(crossTenantTraffic.body.report.rows, []);

  console.log('report security checks passed');
} finally {
  await context.close();
}
