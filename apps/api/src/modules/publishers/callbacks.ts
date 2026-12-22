import { z } from 'zod';
import type { Database, Queryable } from '../../platform/database/database.js';
import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import { FixedWindowLimiter } from '../../platform/http/security-middleware.js';
import {
  validateDestination,
  publicAddress,
  deliver,
} from '../tracking/callbacks.js';
import { expand } from '../tracking/templates.js';
import type { PublisherIdentity } from './workspace.js';

export const callbackAction = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save'),
    callback_url: z.string().trim().min(1).max(2048).nullable(),
    method: z.enum(['GET', 'POST']),
  }),
  z.object({ action: z.literal('test') }),
  z.object({
    action: z.literal('retry'),
    conversion_id: z.string().min(1).max(128),
  }),
]);
const denied = () =>
  new AppError(
    'postbacks_forbidden',
    'authorization',
    'Your agency has not enabled this postback action',
    403
  );
const conflict = () =>
  new AppError(
    'postback_unavailable',
    'conflict',
    'This callback is managed by your agency or is no longer available. Refresh and try again.',
    409
  );
export async function publisherActivity(
  db: Queryable,
  id: string,
  action: string,
  details: Record<string, unknown>
) {
  await db.query(
    'INSERT INTO publisher_portal_activity(id,organization_id,publisher_id,action,details) SELECT $1,p.organization_id,p.id,$3,$4 FROM publishers p WHERE p.id=$2',
    [createPublicId('pac'), id, action, JSON.stringify(details)]
  );
}
export class PublisherCallbacks {
  lookup = publicAddress;
  send = deliver;
  private limiter = new FixedWindowLimiter();
  constructor(private db: Database) {}
  private async current(
    db: Queryable,
    user: PublisherIdentity,
    action: string
  ) {
    const account = (
      await db.query(
        "SELECT a.conversions,a.earnings,a.manage_postbacks,a.retry_postbacks FROM publisher_accounts a JOIN publishers p ON p.id=a.publisher_id WHERE p.id=$1 AND p.status='active' AND a.status='active'",
        [user.publisher_id]
      )
    ).rows[0];
    if (
      !account ||
      (action === 'retry'
        ? !account.conversions || !account.retry_postbacks
        : !account.manage_postbacks)
    )
      throw denied();
    return account;
  }
  async read(user: PublisherIdentity, page: number) {
    const row = (
      await this.db.query(
        'SELECT callback_url,callback_method,callback_auth,callback_publisher_owned FROM publishers WHERE id=$1',
        [user.publisher_id]
      )
    ).rows[0];
    const managed =
      (!!row.callback_url && !row.callback_publisher_owned) ||
      !!row.callback_auth;
    const visible = user.conversions
      ? (
          await this.db.query(
            `SELECT j.conversion_id,j.created_at,j.state,j.attempts,j.http_status,j.inherited,
 CASE WHEN j.state='failed' AND j.inherited=true AND p.callback_publisher_owned=true AND p.callback_auth IS NULL AND a.callback_mode='inherit' AND j.template=p.callback_url AND j.method=p.callback_method THEN true ELSE false END AS retryable
 FROM publisher_callbacks j JOIN publisher_approved_conversions_v3 v ON v.id=j.conversion_id AND v.organization_id=j.organization_id
 JOIN publishers p ON p.id=v.publisher_id AND p.organization_id=v.organization_id JOIN offer_assignments a ON a.id=j.assignment_id AND a.publisher_id=p.id
 WHERE v.publisher_id=$1 ORDER BY j.created_at DESC,j.conversion_id LIMIT 26 OFFSET $2`,
            [user.publisher_id, page * 25]
          )
        ).rows
      : [];
    return {
      configured: !!row.callback_url,
      agency_managed: managed,
      method:
        !managed && user.manage_postbacks ? row.callback_method : undefined,
      callback_url:
        !managed && user.manage_postbacks ? row.callback_url : undefined,
      deliveries: visible.slice(0, 25).map((r) => ({
        ...r,
        retryable: !!r.retryable && user.retry_postbacks,
      })),
      more: visible.length > 25,
    };
  }
  async act(user: PublisherIdentity, body: z.infer<typeof callbackAction>) {
    const id = user.publisher_id;
    if (
      body.action === 'retry'
        ? !user.retry_postbacks || !user.conversions
        : !user.manage_postbacks
    )
      throw denied();
    if (
      !this.limiter.consume(
        id + (body.action === 'test' ? ':test' : ':write'),
        body.action === 'test' ? 5 : 30,
        60000
      ).allowed
    )
      throw new AppError(
        'publisher_callback_limit',
        'rate_limit',
        'Too many postback actions. Try again in a minute.',
        429
      );
    if (body.action === 'save' && body.callback_url) {
      // A publisher must never request agency identity or amounts hidden by permissions.
      const allowed = [
        'click_id',
        'conversion_id',
        'event_type',
        'offer_id',
        'assignment_id',
        'publisher_id',
        'sub1',
        'sub2',
        'sub3',
        'sub4',
        'sub5',
        'utm_source',
        'utm_medium',
        'utm_campaign',
        'utm_content',
        'utm_term',
        ...(user.earnings ? ['payout'] : []),
      ];
      if (
        [...body.callback_url.matchAll(/\{(\w+)\}/g)].some(
          (m) => !allowed.includes(m[1])
        )
      )
        throw new AppError(
          'invalid_macro',
          'validation',
          'Choose a permitted callback macro',
          400
        );
      await validateDestination(body.callback_url, this.lookup);
    }
    if (body.action === 'test') {
      const p = (
        await this.db.query(
          'SELECT callback_url,callback_method,callback_auth,callback_publisher_owned FROM publishers WHERE id=$1',
          [id]
        )
      ).rows[0];
      if (!p.callback_url || !p.callback_publisher_owned || p.callback_auth)
        throw conflict();
      await validateDestination(p.callback_url, this.lookup);
      await this.current(this.db, user, body.action);
      const sample = createPublicId('demo');
      const url = new URL(
        expand(p.callback_url, {
          publisher_id: id,
          conversion_id: sample,
          click_id: sample,
          event_type: 'test',
          payout: '0.00',
          sub1: 'test',
        })
      );
      let status = 0;
      try {
        status = await this.send(url, sample, p.callback_method);
      } catch {
        /* Report a failed test without leaking connection details. */
      }
      await publisherActivity(this.db, id, 'callback_test', {
        http_status: status || null,
      });
      return { http_status: status || null };
    }
    return this.db.withTransaction(async (db) => {
      const row = (
        await db.query(
          'SELECT callback_url,callback_method,callback_auth,callback_publisher_owned FROM publishers WHERE id=$1 FOR UPDATE',
          [id]
        )
      ).rows[0];
      const account = await this.current(db, user, body.action);
      if (
        body.action === 'save' &&
        body.callback_url?.includes('{payout}') &&
        !account.earnings
      )
        throw new AppError(
          'invalid_macro',
          'validation',
          'Payout visibility is disabled',
          400
        );
      if (
        row.callback_auth ||
        (row.callback_url && !row.callback_publisher_owned)
      )
        throw conflict();
      if (body.action === 'save') {
        await db.query(
          'UPDATE publishers SET callback_url=$2,callback_method=$3,callback_publisher_owned=true WHERE id=$1',
          [id, body.callback_url, body.method]
        );
        if (
          row.callback_url !== body.callback_url ||
          row.callback_method !== body.method
        )
          await db.query(
            `UPDATE publisher_callbacks SET state='cancelled',auth=NULL WHERE inherited=true AND assignment_id IN (SELECT id FROM offer_assignments WHERE publisher_id=$1) AND state IN ('pending','failed','sending','held')`,
            [id]
          );
        await publisherActivity(db, id, 'callback_save', {
          host: body.callback_url ? new URL(body.callback_url).hostname : null,
          method: body.method,
        });
      } else {
        const result = await db.query(
          `UPDATE publisher_callbacks SET state='pending',attempts=0,next_attempt=NOW()
 WHERE conversion_id=$1 AND state='failed' AND inherited=true AND auth IS NULL AND template=$3 AND method=$4
 AND assignment_id IN (SELECT id FROM offer_assignments WHERE publisher_id=$2 AND callback_mode='inherit')
 AND conversion_id IN (SELECT id FROM publisher_approved_conversions_v3 WHERE publisher_id=$2)
 RETURNING conversion_id`,
          [body.conversion_id, id, row.callback_url, row.callback_method]
        );
        if (!result.rows.length) throw conflict();
        await publisherActivity(db, id, 'callback_retry', {
          conversion_id: body.conversion_id,
        });
      }
      return { ok: true };
    });
  }
}
