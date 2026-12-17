import { callbackAction } from '../modules/publishers/callbacks.js';
import { reportQuery, reportCsv } from '../modules/publishers/reports.js';
import { Router } from 'express';
import { z } from 'zod';
import type { AppRuntime } from '../app-runtime.js';
import {
  activateSchema,
  loginSchema,
  manageSchema,
} from '../modules/publishers/portal.js';
import { parseBody } from '../platform/http/validation.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import {
  readCookie,
  createSessionCookie,
  clearSessionCookie,
} from '../platform/http/cookies.js';

export function createPublisherPortalRouter({
  portal,
  config,
  authService,
  membershipService,
  billingService,
}: Pick<
  AppRuntime,
  'portal' | 'config' | 'authService' | 'membershipService' | 'billingService'
>) {
  const router = Router();
  const cookies = {
    ...config,
    sessionCookieName: config.sessionCookieName + '_publisher',
  };
  const token = (header?: string) =>
    readCookie(header, cookies.sessionCookieName) ?? '';
  router.use(['/publisher', '/publishers/:id/portal'], (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  router.get('/publishers/:id/portal', async (req, res) => {
    const actor = await membershipService.requireOrganizationActor(
      await requireAuthenticatedActor(req, authService, config)
    );
    res.json(await portal.settings(actor, req.params.id));
  });
  router.post('/publishers/:id/portal', async (req, res) => {
    const actor = await membershipService.requireOrganizationActor(
      await requireAuthenticatedActor(req, authService, config)
    );
    await billingService.requireOrganizationWriteAccess(actor);
    res.json(
      await portal.manage(
        actor,
        req.params.id,
        parseBody(manageSchema, req.body)
      )
    );
  });
  router.post('/publisher/activate', async (req, res) => {
    const { token, password } = parseBody(activateSchema, req.body);
    res.json(await portal.activate(token, password));
  });
  router.post('/publisher/login', async (req, res) => {
    const login = await portal.login(parseBody(loginSchema, req.body));
    res.setHeader(
      'Set-Cookie',
      createSessionCookie(cookies, login.token, login.expires)
    );
    res.json({ ok: true });
  });
  router.post('/publisher/logout', async (req, res) => {
    await portal.logout(token(req.headers.cookie));
    res.setHeader('Set-Cookie', clearSessionCookie(cookies));
    res.status(204).end();
  });
  router.get('/publisher/session', async (req, res) => {
    res.json(await portal.session(token(req.headers.cookie)));
  });
  router.get('/publisher/conversions', async (req, res) => {
    const { page } = parseBody(
      z.object({
        page: z.coerce.number().int().min(0).max(10000000).default(0),
      }),
      req.query
    );
    res.json(await portal.conversions(token(req.headers.cookie), page));
  });
  router.get('/publisher/conversions/:id', async (req, res) => {
    res.json(
      await portal.conversions(token(req.headers.cookie), 0, req.params.id)
    );
  });
  router.get('/publisher/dashboard', async (req, res) => {
    const { days } = parseBody(
      z.object({
        days: z.coerce
          .number()
          .refine((v) => [7, 30, 90].includes(v))
          .default(30),
      }),
      req.query
    );
    res.json(await portal.dashboard(token(req.headers.cookie), days));
  });
  router.get('/publisher/offers', async (req, res) => {
    const { page, q } = parseBody(
      z.object({
        page: z.coerce.number().int().min(0).max(10000000).default(0),
        q: z.string().trim().max(120).default(''),
      }),
      req.query
    );
    res.json(await portal.offers(token(req.headers.cookie), page, q));
  });
  router.get('/publisher/offers/:id', async (req, res) => {
    res.json(
      await portal.offers(token(req.headers.cookie), 0, '', req.params.id)
    );
  });
  router.get('/publisher/postbacks', async (req, res) => {
    const { page } = parseBody(
      z.object({
        page: z.coerce.number().int().min(0).max(10000000).default(0),
      }),
      req.query
    );
    res.json(await portal.callbackSettings(token(req.headers.cookie), page));
  });
  router.post('/publisher/postbacks', async (req, res) => {
    res.json(
      await portal.callbackChange(
        token(req.headers.cookie),
        parseBody(callbackAction, req.body)
      )
    );
  });
  router.get('/publisher/reports', async (req, res) => {
    const query = parseBody(reportQuery, req.query);
    const result = await portal.report(token(req.headers.cookie), query);
    if (query.format === 'csv') {
      res
        .set('Content-Type', 'text/csv; charset=utf-8')
        .set(
          'Content-Disposition',
          'attachment; filename="publisher-' + query.type + '.csv"'
        )
        .send(reportCsv(result.columns, result.rows));
    } else res.json(result);
  });
  return router;
}
