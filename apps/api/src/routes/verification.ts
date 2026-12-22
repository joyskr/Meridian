import { Router } from 'express';
import { z } from 'zod';
import type { AppRuntime } from '../app-runtime.js';
import { rulesBody, importBody } from '../modules/verification/verification.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { parseBody } from '../platform/http/validation.js';
export function createVerificationRouter({
  verification,
  authService,
  membershipService,
  billingService,
  config,
}: Pick<
  AppRuntime,
  | 'verification'
  | 'authService'
  | 'membershipService'
  | 'billingService'
  | 'config'
>) {
  const router = Router();
  router.use('/verification', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  const actor = async (req: Parameters<typeof requireAuthenticatedActor>[0]) =>
    membershipService.requireOrganizationActor(
      await requireAuthenticatedActor(req, authService, config)
    );
  router.get('/verification/offers/:id', async (req, res) =>
    res.json(await verification.rules(await actor(req), String(req.params.id)))
  );
  router.patch('/verification/offers/:id', async (req, res) => {
    const a = await actor(req);
    await billingService.requireOrganizationWriteAccess(a);
    res.json(
      await verification.rules(
        a,
        String(req.params.id),
        parseBody(rulesBody, req.body)
      )
    );
  });
  router.get('/verification/advertisers/:id', async (req, res) => {
    const query = parseBody(
      z.object({
        page: z.coerce.number().int().min(0).max(1000000).default(0),
      }),
      req.query
    );
    res.json(
      await verification.list(
        await actor(req),
        String(req.params.id),
        query.page
      )
    );
  });
  for (const action of ['preview', 'import'] as const)
    router.post('/verification/advertisers/:id/' + action, async (req, res) => {
      const a = await actor(req);
      await billingService.requireOrganizationWriteAccess(a);
      res.json(
        await verification[action](
          a,
          String(req.params.id),
          parseBody(importBody, req.body)
        )
      );
    });
  return router;
}
