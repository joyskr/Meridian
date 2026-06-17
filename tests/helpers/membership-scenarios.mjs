import request from 'supertest';
import { createMembershipSeed, findUserByEmail } from './auth-test-context.mjs';

export async function createVerifiedUser(context, email, password = 'Password123!') {
  const signUpResponse = await request(context.app).post('/auth/signup').send({
    email,
    password
  });

  const verificationToken = readTokenFromVerificationLink(
    signUpResponse.headers['x-debug-verification-link'] ?? signUpResponse.headers['x-debug-auth-token']
  );

  await request(context.app).post('/auth/verify-email').send({
    token: verificationToken
  });

  const user = await findUserByEmail(context.pool, email);

  return {
    email,
    password,
    userId: user.id
  };
}

export async function loginAgent(context, email, password = 'Password123!') {
  const agent = createBrowserAgent(context);
  const loginResponse = await agent.post('/auth/login').send({
    email,
    password
  });
  const rawSessionToken = readSessionToken(loginResponse.headers['set-cookie'], context.runtime.config.sessionCookieName);

  return {
    agent,
    loginResponse,
    rawSessionToken
  };
}

export function createBrowserAgent(context) {
  return attachBrowserOrigin(request.agent(context.app), context.runtime.config.webOrigin);
}

export async function createOrganization(agent, name) {
  const response = await agent.post('/organizations').send({
    name
  });

  return response.body;
}

export async function addOrganizationMember(
  context,
  {
    organizationId,
    email,
    role,
    status = 'active',
    managerMembershipId = null,
    password = 'Password123!'
  }
) {
  const user = await createVerifiedUser(context, email, password);
  const membershipId = await createMembershipSeed(context.pool, {
    organizationId,
    userId: user.userId,
    role,
    status,
    managerMembershipId
  });

  return {
    ...user,
    membershipId
  };
}

function attachBrowserOrigin(agent, origin) {
  for (const method of ['get', 'post', 'patch', 'delete', 'put', 'head', 'options']) {
    const original = agent[method].bind(agent);
    agent[method] = (...args) => original(...args).set('Origin', origin);
  }

  return agent;
}

function readSessionToken(setCookieHeaders, cookieName) {
  const headers = Array.isArray(setCookieHeaders) ? setCookieHeaders : [];
  const cookieHeader = headers.find((header) => header.startsWith(`${cookieName}=`));

  if (!cookieHeader) {
    return null;
  }

  const match = cookieHeader.match(new RegExp(`^${cookieName}=([^;]+)`));
  return match?.[1] ?? null;
}

function readTokenFromVerificationLink(value) {
  if (!value) {
    return null;
  }

  if (typeof value !== 'string') {
    return null;
  }

  try {
    const url = new URL(value);
    return url.searchParams.get('token');
  } catch {
    return value;
  }
}
