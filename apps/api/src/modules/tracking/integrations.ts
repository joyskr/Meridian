import { FixedWindowLimiter } from '../../platform/http/security-middleware.js';
import type { Request } from 'express';
import { z } from 'zod';
import {
  authorize,
  logPostback,
  generateSecret,
  digest,
  seal,
  open,
  validateIps,
} from './postbacks.js';
import { validateDestination, publicAddress, deliver } from './callbacks.js';
import type { Database } from '../../platform/database/database.js';
import type { RuntimeConfig } from '../../platform/config/env.js';
import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { ConversionRepository } from '../conversions/conversion-repository.js';
import { buildFinalizedSnapshot } from '../conversions/conversion-service.js';
import { TrackingRepository } from './tracking-repository.js';
import { ensureTrackingResolutionAvailable } from './tracking-service.js';
import { clickValues, expand } from './templates.js';
import { drainCallbacks } from './callbacks.js';
import type { ApprovedAttributionParameters } from './tracking-types.js';

export const partnerSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('rotate'), mode: z.enum(['api_key', 'hmac']) }),
  z.object({
    action: z.literal('settings'),
    enabled: z.boolean(),
    allowed_ips: z.array(z.string().trim().min(1).max(64)).max(50),
  }),
  z.object({ action: z.literal('revoke') }),
  z.object({
    action: z.literal('save'),
    callback_url: z.string().trim().min(1).max(2048).nullable(),
    method: z.enum(['GET', 'POST']),
    token: z
      .string()
      .regex(/^[!-~]{1,512}$/)
      .nullable()
      .optional(),
  }),
  z.object({ action: z.literal('test') }),
  z.object({ action: z.literal('retry'), conversion_id: z.string().min(1) }),
]);
type PartnerAction = z.infer<typeof partnerSchema>;
function forbidden() {
  return new AppError(
    'integration_forbidden',
    'authorization',
    'Insufficient integration permissions',
    403
  );
}
export class Integrations {
  constructor(
    private db: Database,
    private config: RuntimeConfig
  ) {}
  lookup = publicAddress;
  send = deliver;
  private cleanup = 0;
  private testLimits = new FixedWindowLimiter();
  async drain() {
    if (Date.now() > this.cleanup) {
      await this.db.query('DELETE FROM postback_nonces WHERE created_at<$1', [
        new Date(Date.now() - 900000),
      ]);
      await this.db.query('DELETE FROM postback_logs WHERE created_at<$1', [
        new Date(Date.now() - 7 * 86400000),
      ]);
      this.cleanup = Date.now() + 600000;
    }
    return drainCallbacks(this.db, this.config.encryptionKey, this.send);
  }
  authorize(id: string, req: Request) {
    return authorize(this.db, this.config.encryptionKey, id, req);
  }
  log(id: string, outcome: string) {
    return logPostback(this.db, id, outcome);
  }
  async partner(
    actor: OrganizationActor,
    kind: 'advertisers' | 'publishers',
    id: string,
    body?: PartnerAction
  ) {
    const org = actor.organizationId,
      role = actor.membership.role,
      admin = ['owner', 'admin'].includes(role),
      write = admin || role === 'manager',
      adv = kind === 'advertisers';
    if (
      (!write && role !== 'analyst') ||
      (body &&
        (!write ||
          (!admin &&
            (adv || (body.action === 'save' && body.token !== undefined)))))
    )
      throw forbidden();
    const row = (
      await this.db.query(
        adv
          ? 'SELECT a.id,i.mode,i.enabled,i.allowed_ips,i.credential,i.updated_at FROM advertisers a LEFT JOIN advertiser_integrations i ON i.advertiser_id=a.id WHERE a.organization_id=$1 AND a.id=$2'
          : 'SELECT id,callback_url,callback_method,callback_auth FROM publishers WHERE organization_id=$1 AND id=$2',
        [org, id]
      )
    ).rows[0];
    if (!row)
      throw new AppError(
        'partner_missing',
        'not_found',
        'Partner not found',
        404
      );
    if (!body) {
      if (adv)
        return {
          mode: row.mode ?? 'api_key',
          enabled: !!row.enabled,
          configured: !!row.credential,
          allowed_ips:
            admin && row.allowed_ips ? row.allowed_ips.split(',') : [],
          updated_at: row.updated_at,
          logs: (
            await this.db.query(
              'SELECT outcome,created_at FROM postback_logs WHERE advertiser_id=$1 ORDER BY created_at DESC LIMIT 20',
              [id]
            )
          ).rows,
        };
      return {
        callback_url: write ? row.callback_url : undefined,
        method: row.callback_method,
        authenticated: !!row.callback_auth,
        logs: (
          await this.db.query(
            'SELECT c.conversion_id,c.created_at,c.state,c.attempts,c.http_status FROM publisher_callbacks c JOIN offer_assignments a ON a.id=c.assignment_id WHERE c.organization_id=$1 AND a.publisher_id=$2 ORDER BY c.created_at DESC LIMIT 20',
            [org, id]
          )
        ).rows,
      };
    }
    let secret: string | undefined, status: number | undefined;
    if (!adv && body.action === 'test' && row.callback_url) {
      if (!this.testLimits.consume(org, 10, 60000).allowed)
        throw new AppError(
          'callback_test_limit',
          'rate_limit',
          'Try again in a minute',
          429
        );
      await validateDestination(row.callback_url, this.lookup);
      const sample = createPublicId('demo');
      const url = new URL(
        expand(row.callback_url, {
          conversion_id: sample,
          publisher_id: id,
          click_id: sample,
          event_type: 'test',
          payout: '0.00',
          sub1: 'test',
        })
      );
      try {
        status = await this.send(
          url,
          sample,
          row.callback_method,
          row.callback_auth
            ? open(this.config.encryptionKey, id, row.callback_auth)
            : undefined
        );
      } catch {
        status = 0;
      }
    }
    if (!adv && body.action === 'save' && body.callback_url)
      await validateDestination(body.callback_url, this.lookup);
    await this.db.withTransaction(async (client) => {
      if (adv && body.action === 'rotate') {
        secret = generateSecret();
        const credential =
          body.mode === 'hmac'
            ? seal(this.config.encryptionKey, id, secret)
            : digest(secret);
        await client.query(
          'INSERT INTO advertiser_integrations(advertiser_id,mode,credential) VALUES ($1,$2,$3) ON CONFLICT(advertiser_id) DO UPDATE SET mode=$2,credential=$3,enabled=true,updated_at=NOW()',
          [id, body.mode, credential]
        );
      } else if (adv && body.action === 'settings' && row.credential) {
        validateIps(body.allowed_ips);
        await client.query(
          'UPDATE advertiser_integrations SET enabled=$2,allowed_ips=$3,updated_at=NOW() WHERE advertiser_id=$1 AND credential IS NOT NULL',
          [id, body.enabled, body.allowed_ips.join(',')]
        );
      } else if (adv && body.action === 'revoke') {
        await client.query(
          'UPDATE advertiser_integrations SET enabled=false,credential=NULL,updated_at=NOW() WHERE advertiser_id=$1',
          [id]
        );
      } else if (!adv && body.action === 'save') {
        const locked = (
          await client.query(
            'SELECT callback_url,callback_method,callback_auth FROM publishers WHERE id=$1 AND organization_id=$2 FOR UPDATE',
            [id, org]
          )
        ).rows[0];
        if (!admin && locked.callback_auth) throw forbidden();
        const same =
          locked.callback_url === body.callback_url &&
          locked.callback_method === body.method;
        const auth =
          body.token && body.callback_url
            ? seal(this.config.encryptionKey, id, body.token)
            : body.token === undefined && same
              ? locked.callback_auth
              : null;
        await client.query(
          'UPDATE publishers SET callback_url=$1,callback_method=$2,callback_auth=$3,callback_publisher_owned=false WHERE id=$4 AND organization_id=$5',
          [body.callback_url, body.method, auth, id, org]
        );
        if (!same || auth !== locked.callback_auth)
          await client.query(
            "UPDATE publisher_callbacks SET state='cancelled',auth=NULL WHERE organization_id=$1 AND inherited=true AND assignment_id IN (SELECT id FROM offer_assignments WHERE publisher_id=$2) AND state IN ('pending','failed','sending','held')",
            [org, id]
          );
      } else if (!adv && body.action === 'retry') {
        const r = await client.query(
          "UPDATE publisher_callbacks SET state='pending',attempts=0,next_attempt=NOW() WHERE conversion_id=$1 AND organization_id=$2 AND state='failed' AND assignment_id IN (SELECT id FROM offer_assignments WHERE publisher_id=$3) RETURNING conversion_id",
          [body.conversion_id, org, id]
        );
        if (!r.rows.length)
          throw new AppError(
            'retry_unavailable',
            'conflict',
            'No failed delivery available',
            409
          );
      } else if (status === undefined)
        throw new AppError(
          'invalid_action',
          'validation',
          'Configure the integration first or choose a valid action',
          400
        );
      await client.query(
        'INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [
          createPublicId('aud'),
          org,
          actor.user.id,
          actor.membership.id,
          adv ? 'advertiser_update' : 'publisher_update',
          adv ? 'advertiser' : 'publisher',
          id,
          JSON.stringify({
            before: null,
            after: null,
            metadata: {
              integration: body.action,
              status,
              mode: body.action === 'rotate' ? body.mode : undefined,
              enabled: body.action === 'settings' ? body.enabled : undefined,
            },
          }),
        ]
      );
    });
    return { secret, status };
  }
  async assignment(actor: OrganizationActor, id: string) {
    if (!['owner', 'admin', 'manager'].includes(actor.membership.role))
      throw new AppError(
        'integration_forbidden',
        'authorization',
        'Only workspace managers can access tracking tools',
        403
      );
    const { rows } = await this.db.query(
      `SELECT a.id,a.status,a.tracking_token,a.callback_mode,a.callback_method,a.callback_url,p.callback_url AS default_url,a.offer_id,o.advertiser_id,i.mode,i.enabled FROM offer_assignments a JOIN publishers p ON p.id=a.publisher_id JOIN offers o ON o.id=a.offer_id LEFT JOIN advertiser_integrations i ON i.advertiser_id=o.advertiser_id WHERE a.organization_id=$1 AND a.id=$2`,
      [actor.organizationId, id]
    );
    if (!rows[0])
      throw new AppError(
        'assignment_missing',
        'not_found',
        'Assignment not found',
        404
      );
    return rows[0];
  }
  async details(actor: OrganizationActor, id: string) {
    const row = await this.assignment(actor, id);
    const events = await this.db.query(
      'SELECT event_code,event_name FROM offer_event_definitions WHERE offer_id=$1 ORDER BY event_code',
      [row.offer_id]
    );

    const history = await this.db.query(
      'SELECT conversion_id,state,attempts,http_status,created_at FROM publisher_callbacks WHERE organization_id=$1 AND assignment_id=$2 ORDER BY created_at DESC LIMIT 10',
      [actor.organizationId, id]
    );
    return {
      advertiser_id: row.advertiser_id,
      auth_mode: row.enabled ? row.mode : 'disabled',
      callback_mode: row.callback_mode,
      method: row.callback_method,
      events: events.rows,
      callback_url: row.callback_url,
      configured: !!(row.callback_mode === 'inherit'
        ? row.default_url
        : row.callback_url),
      deliveries: history.rows,
    };
  }
  async configure(
    actor: OrganizationActor,
    id: string,
    template: string | null,
    mode: 'inherit' | 'custom' | 'disabled' = template ? 'custom' : 'disabled',
    method = 'GET'
  ) {
    const row = await this.assignment(actor, id);
    if (mode === 'custom')
      await validateDestination(template ?? '', this.lookup);
    else template = null;
    await this.db.withTransaction(async (client) => {
      await client.query(
        'UPDATE offer_assignments SET callback_url=$1,callback_mode=$4,callback_method=$5, updated_at=NOW() WHERE organization_id=$2 AND id=$3',
        [template, actor.organizationId, id, mode, method]
      );
      if (
        row.callback_url !== template ||
        row.callback_mode !== mode ||
        row.callback_method !== method
      )
        await client.query(
          "UPDATE publisher_callbacks SET state='cancelled' WHERE assignment_id=$1 AND organization_id=$2 AND state IN ('pending','failed','sending','held')",
          [id, actor.organizationId]
        );
      const host = (url: string | null) => (url ? new URL(url).hostname : null);
      await client.query(
        `INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details)
 VALUES ($1,$2,$3,$4,'offer_assignment_update','offer_assignment',$5,$6)`,
        [
          createPublicId('aud'),
          actor.organizationId,
          actor.user.id,
          actor.membership.id,
          id,
          JSON.stringify({
            before: { callback_host: host(row.callback_url) },
            after: { callback_host: host(template) },
            metadata: { callback_changed: true },
          }),
        ]
      );
    });
    return this.details(actor, id);
  }
  async simulate(
    actor: OrganizationActor,
    id: string,
    event: string | undefined,
    attribution: ApprovedAttributionParameters
  ) {
    const row = await this.assignment(actor, id);
    if (row.callback_mode === 'inherit') row.callback_url = row.default_url;
    const resolution = await new TrackingRepository(
      this.db
    ).findTrackingAssignmentByToken(row.tracking_token);
    ensureTrackingResolutionAvailable(resolution);
    const values = clickValues(resolution, createPublicId('demo'), attribution);
    const redirect_url = expand(resolution.redirect_url, values);
    if (!event) return { redirect_url, click_id: values.click_id };
    const repo = new ConversionRepository(this.db);
    const definition = await repo.findOfferEventDefinition(row.offer_id, event);
    const context = await repo.findFinalizationContext(id, event);
    if (!definition || !context)
      throw new AppError(
        'invalid_event',
        'validation',
        'Choose a configured offer event',
        400
      );
    const conversion_id = createPublicId('demo');
    const snap = buildFinalizedSnapshot(conversion_id, context, definition);
    const eligible = snap.postbackEligible && snap.conversionVisibleToPublisher;
    return {
      redirect_url,
      click_id: values.click_id,
      conversion_id,
      advertiser_payout: snap.advertiserPayout,
      publisher_payout: snap.publisherPayout,
      eligible,
      callback_preview:
        eligible && row.callback_url && actor.membership.role !== 'manager'
          ? expand(row.callback_url, {
              ...values,
              conversion_id,
              event_type: event,
              payout: snap.publisherPayout,
            })
          : null,
    };
  }
}
