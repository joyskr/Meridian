import { Router } from 'express';
import type { AppRuntime } from '../app-runtime.js';
import { policyBody, blockBody } from '../modules/fraud/management.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { parseBody } from '../platform/http/validation.js';
export function createFraudRouter({
  fraud,
  authService,
  membershipService,
  billingService,
  config,
}: Pick<
  AppRuntime,
  'fraud' | 'authService' | 'membershipService' | 'billingService' | 'config'
>) {
  const router = Router();
  router.use('/fraud', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  const actor = async (req: Parameters<typeof requireAuthenticatedActor>[0]) =>
    membershipService.requireOrganizationActor(
      await requireAuthenticatedActor(req, authService, config)
    );
  router.get('/fraud/settings', async (req, res) => {
    res.json(await fraud.read(await actor(req)));
  });
  router.patch('/fraud/settings', async (req, res) => {
    const a = await actor(req);
    await billingService.requireOrganizationWriteAccess(a);
    res.json(await fraud.save(a, parseBody(policyBody, req.body)));
  });
  router.post('/fraud/blocks', async (req, res) => {
    const a = await actor(req);
    await billingService.requireOrganizationWriteAccess(a);
    res.status(201).json(await fraud.add(a, parseBody(blockBody, req.body)));
  });
  router.delete('/fraud/blocks/:id', async (req, res) => {
    const a = await actor(req);
    await billingService.requireOrganizationWriteAccess(a);
    res.json(await fraud.remove(a, String(req.params.id)));
  });
  return router;
}
