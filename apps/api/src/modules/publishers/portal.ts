import {
  PublisherFinance,
  PaymentConfirmations,
  financeQuery,
} from './finance.js';
import type { BillingService } from '../billing/billing-service.js';
import { PublisherCallbacks, callbackAction } from './callbacks.js';
import { PublisherReports, reportQuery } from './reports.js';
import { type PublisherIdentity, PublisherWorkspace } from './workspace.js';
import { hash, compare } from 'bcryptjs';
import { z } from 'zod';
import type { Database, Queryable } from '../../platform/database/database.js';
import type { RuntimeConfig } from '../../platform/config/env.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { createPublicId } from '../../platform/security/ids.js';
import {
  createOpaqueToken,
  hashOpaqueToken,
} from '../../platform/security/token.js';
import { AppError } from '../../platform/http/shared-error.js';

const email = z.string().trim().email().max(254).toLowerCase();
const password = z
  .string()
  .min(10)
  .max(72)
  .refine((s) => Buffer.byteLength(s) <= 72, 'Use at most 72 bytes');
export const loginSchema = z.object({
  publisher_id: z.string().trim().min(1).max(128),
  email,
  password,
});
export const activateSchema = z.object({
  token: z.string().length(43),
  password,
});
export const manageSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('invite'),
    email,
    conversions: z.boolean().default(true),
    earnings: z.boolean().default(true),
    payments: z.boolean().default(true),
    manage_postbacks: z.boolean().default(false),
    retry_postbacks: z.boolean().default(false),
    reports: z.boolean().default(true),
    export_reports: z.boolean().default(true),
  }),
  z.object({
    action: z.literal('permissions'),
    conversions: z.boolean(),
    earnings: z.boolean(),
    payments: z.boolean().optional(),
    manage_postbacks: z.boolean().optional(),
    retry_postbacks: z.boolean().optional(),
    reports: z.boolean().optional(),
    export_reports: z.boolean().optional(),
  }),
  z.object({
    action: z.enum(['resend', 'suspend', 'resume', 'reset', 'disable']),
  }),
]);
type Change = z.infer<typeof manageSchema>;
const invalid = () =>
  new AppError(
    'publisher_unauthorized',
    'authentication',
    'Check the publisher ID, email and password or contact your agency.',
    401
  );
const unavailable = () =>
  new AppError(
    'portal_conflict',
    'conflict',
    'This action is unavailable. Refresh the publisher and try again.',
    409
  );
const missing = () =>
  new AppError('not_found', 'not_found', 'Record not found', 404);
const expired = () =>
  new AppError(
    'link_expired',
    'validation',
    'This link is invalid or expired. Ask your agency for a new link.',
    400
  );
function requireAdmin(actor: OrganizationActor) {
  if (!['owner', 'admin'].includes(actor.membership.role))
    throw new AppError(
      'portal_forbidden',
      'authorization',
      'Agency owner or admin required',
      403
    );
}
export class PublisherPortal {
  callbacks: PublisherCallbacks;
  constructor(
    private db: Database,
    private config: RuntimeConfig,
    private billing: Pick<BillingService, 'requireOrganizationWriteAccess'>
  ) {
    this.callbacks = new PublisherCallbacks(db);
  }
  private digest(value: string) {
    return hashOpaqueToken('publisher:' + value, this.config.sessionSecret);
  }
  private async publisher(
    db: Queryable,
    actor: OrganizationActor,
    id: string,
    lock = false
  ) {
    requireAdmin(actor);
    const p = (
      await db.query(
        'SELECT id,status FROM publishers WHERE id=$1 AND organization_id=$2' +
          (lock ? ' FOR UPDATE' : ''),
        [id, actor.organizationId]
      )
    ).rows[0];
    if (!p) throw missing();
    return p;
  }
  async settings(actor: OrganizationActor, id: string) {
    await this.publisher(this.db, actor, id);
    const account = (
      await this.db.query(
        'SELECT email,status,conversions,earnings,payments,manage_postbacks,retry_postbacks,reports,export_reports,last_login,challenge_expires FROM publisher_accounts WHERE publisher_id=$1',
        [id]
      )
    ).rows[0];
    return {
      activity: (
        await this.db.query(
          'SELECT action,details,created_at FROM publisher_portal_activity WHERE publisher_id=$1 AND organization_id=$2 ORDER BY created_at DESC LIMIT 10',
          [id, actor.organizationId]
        )
      ).rows.map((r) => ({ ...r, details: JSON.parse(r.details) })),
      account: account ?? null,
      email_delivery: !!(this.config.resendKey && this.config.publisherFrom),
    };
  }
  async manage(actor: OrganizationActor, id: string, input: Change) {
    const { action } = input;
    const challenge = await this.db.withTransaction(async (db) => {
      const p = await this.publisher(db, actor, id, true);
      if (p.status !== 'active') throw unavailable();
      const old = (
        await db.query(
          'SELECT status,email FROM publisher_accounts WHERE publisher_id=$1 FOR UPDATE',
          [id]
        )
      ).rows[0];
      let link: { email: string; url: string } | undefined;
      if (action === 'invite' || action === 'resend' || action === 'reset') {
        if (
          (action === 'invite' && old && old.status !== 'disabled') ||
          (action === 'resend' && old?.status !== 'invited') ||
          (action === 'reset' && old?.status !== 'active')
        )
          throw unavailable();
        const to = action === 'invite' ? input.email : old.email;
        const token = createOpaqueToken();
        const expires = new Date(
          Date.now() +
            60000 *
              (action === 'reset'
                ? this.config.passwordResetTtlMinutes
                : this.config.emailVerificationTtlHours * 60)
        );
        if (action === 'invite') {
          await db.query(
            `INSERT INTO publisher_accounts(publisher_id,email,status,conversions,earnings,payments,manage_postbacks,retry_postbacks,reports,export_reports) VALUES ($1,$2,'invited',$3,$4,$9,$5,$6,$7,$8)
 ON CONFLICT(publisher_id) DO UPDATE SET email=$2,status='invited',last_login=NULL,conversions=$3,earnings=$4,payments=$9,manage_postbacks=$5,retry_postbacks=$6,reports=$7,export_reports=$8,password_hash=NULL,session_hash=NULL`,
            [
              id,
              to,
              input.conversions,
              input.earnings,
              input.manage_postbacks,
              input.retry_postbacks,
              input.reports,
              input.export_reports,
              input.payments,
            ]
          );
        }
        await db.query(
          'UPDATE publisher_accounts SET challenge_hash=$2,challenge_expires=$3 WHERE publisher_id=$1',
          [id, this.digest(token), expires]
        );
        const url = new URL('/publisher/activate', this.config.webOrigin);
        url.hash = token;
        link = { email: to, url: url.href };
      } else {
        if (!old || old.status === 'disabled') throw unavailable();
        if (action === 'permissions') {
          if (!input.earnings) {
            const changed = await db.query(
              "UPDATE publishers SET callback_url=NULL WHERE id=$1 AND callback_publisher_owned=true AND callback_url LIKE '%{payout}%' RETURNING id",
              [id]
            );
            if (changed.rows.length)
              await db.query(
                "UPDATE publisher_callbacks SET state='cancelled',auth=NULL WHERE inherited=true AND assignment_id IN (SELECT id FROM offer_assignments WHERE publisher_id=$1) AND state IN ('pending','failed','sending','held')",
                [id]
              );
          }

          await db.query(
            'UPDATE publisher_accounts SET conversions=$2,earnings=$3,manage_postbacks=COALESCE($4,manage_postbacks),retry_postbacks=COALESCE($5,retry_postbacks),reports=COALESCE($6,reports),export_reports=COALESCE($7,export_reports),payments=COALESCE($8,payments) WHERE publisher_id=$1',
            [
              id,
              input.conversions,
              input.earnings,
              input.manage_postbacks ?? null,
              input.retry_postbacks ?? null,
              input.reports ?? null,
              input.export_reports ?? null,
              input.payments ?? null,
            ]
          );
        } else {
          if (
            (action === 'suspend' && old.status !== 'active') ||
            (action === 'resume' && old.status !== 'suspended')
          )
            throw unavailable();
          const state =
            action === 'resume'
              ? 'active'
              : action === 'suspend'
                ? 'suspended'
                : 'disabled';
          await db.query(
            `UPDATE publisher_accounts SET status=$2,session_hash=NULL,session_expires=NULL,challenge_hash=NULL,challenge_expires=NULL${state === 'disabled' ? ',password_hash=NULL' : ''} WHERE publisher_id=$1`,
            [id, state]
          );
        }
      }
      await db.query(
        `INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,'publisher_portal_update','publisher',$5,$6)`,
        [
          createPublicId('aud'),
          actor.organizationId,
          actor.user.id,
          actor.membership.id,
          id,
          JSON.stringify({
            before: { status: old?.status ?? 'disabled' },
            after:
              'conversions' in input
                ? {
                    conversions: input.conversions,
                    earnings: input.earnings,
                    manage_postbacks: input.manage_postbacks,
                    retry_postbacks: input.retry_postbacks,
                    reports: input.reports,
                    export_reports: input.export_reports,
                    payments: input.payments,
                  }
                : null,
            metadata: { action },
          }),
        ]
      );
      return link;
    });
    if (!challenge) return { delivery: 'none' };
    if (!this.config.resendKey || !this.config.publisherFrom)
      return { delivery: 'manual', link: challenge.url };
    try {
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + this.config.resendKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.config.publisherFrom,
          to: [challenge.email],
          subject:
            action === 'reset'
              ? 'Reset your publisher password'
              : 'Your publisher portal invitation',
          text:
            'Set your publisher password using this one-time link.\n' +
            challenge.url +
            '\nPublisher ID ' +
            id +
            '\nIf you did not expect this email, ignore it.',
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (result.ok) return { delivery: 'sent' };
    } catch {
      /* The agency can retry without exposing the token. */
    }
    return { delivery: 'failed' };
  }
  async activate(token: string, password: string) {
    const digest = this.digest(token);
    const found = (
      await this.db.query(
        "SELECT publisher_id FROM publisher_accounts WHERE challenge_hash=$1 AND challenge_expires>NOW() AND status IN ('invited','active')",
        [digest]
      )
    ).rows[0];
    if (!found) throw expired();
    const result = await this.db.query(
      `UPDATE publisher_accounts SET password_hash=$1,status='active',challenge_hash=NULL,challenge_expires=NULL,session_hash=NULL,session_expires=NULL WHERE challenge_hash=$2 AND challenge_expires>NOW() AND status IN ('invited','active') RETURNING publisher_id`,
      [await hash(password, 12), digest]
    );
    if (!result.rows.length) throw expired();
    return result.rows[0];
  }
  async login(input: z.infer<typeof loginSchema>) {
    const account = (
      await this.db.query(
        "SELECT a.password_hash FROM publisher_accounts a JOIN publishers p ON a.publisher_id=p.id WHERE p.id=$1 AND a.email=$2 AND a.status='active' AND p.status='active'",
        [input.publisher_id, input.email]
      )
    ).rows[0];
    const valid = await compare(
      input.password,
      account?.password_hash ??
        '$2b$12$C6UzMDM.H6dfI/f/IKcEe.4n1m1Fma0.fQ7.2wx8v4RCD7lXWuF.u'
    );
    if (!valid || !account) throw invalid();
    const token = createOpaqueToken(),
      expires = new Date(Date.now() + 3600000 * this.config.sessionTtlHours);
    const changed = await this.db.query(
      "UPDATE publisher_accounts SET session_hash=$1,session_expires=$2,last_login=NOW() WHERE publisher_id=$3 AND password_hash=$4 AND status='active' RETURNING publisher_id",
      [this.digest(token), expires, input.publisher_id, account.password_hash]
    );
    if (!changed.rows.length) throw invalid();
    return { token, expires };
  }
  async logout(token: string) {
    await this.db.query(
      'UPDATE publisher_accounts SET session_hash=NULL,session_expires=NULL WHERE session_hash=$1',
      [this.digest(token)]
    );
  }
  async session(token: string) {
    if (!token) throw invalid();
    const row = (
      await this.db.query<
        PublisherIdentity & { publisher: string; agency: string; email: string }
      >(
        `SELECT p.id AS publisher_id,p.name AS publisher,o.name AS agency,a.email,a.conversions,a.earnings,a.payments,a.manage_postbacks,a.retry_postbacks,a.reports,a.export_reports FROM publisher_accounts a JOIN publishers p ON p.id=a.publisher_id JOIN organizations o ON o.id=p.organization_id WHERE a.session_hash=$1 AND a.session_expires>NOW() AND a.status='active' AND p.status='active'`,
        [this.digest(token)]
      )
    ).rows[0];
    if (!row) throw invalid();
    return row;
  }
  async earnings(token: string) {
    return new PublisherFinance(this.db).earnings(await this.session(token));
  }
  async payments(token: string, q: z.infer<typeof financeQuery>, id?: string) {
    return new PublisherFinance(this.db).payments(
      await this.session(token),
      q,
      id
    );
  }
  paymentConfirmations() {
    return new PaymentConfirmations(this.db);
  }
  async callbackSettings(token: string, page: number) {
    return this.callbacks.read(await this.session(token), page);
  }
  async callbackChange(token: string, input: z.infer<typeof callbackAction>) {
    const user = await this.session(token);
    const publisher = (
      await this.db.query(
        'SELECT organization_id FROM publishers WHERE id=$1',
        [user.publisher_id]
      )
    ).rows[0];
    await this.billing.requireOrganizationWriteAccess({
      organizationId: publisher.organization_id,
    });
    return this.callbacks.act(user, input);
  }
  async report(token: string, input: z.infer<typeof reportQuery>) {
    return new PublisherReports(this.db).read(await this.session(token), input);
  }
  async dashboard(token: string, days: number) {
    return new PublisherWorkspace(this.db).dashboard(
      await this.session(token),
      days
    );
  }
  async offers(token: string, page: number, q: string, id?: string) {
    return new PublisherWorkspace(this.db).offers(
      await this.session(token),
      page,
      q,
      id
    );
  }
  async conversions(token: string, page: number, id?: string) {
    const account = await this.session(token);
    if (!account.conversions)
      throw new AppError(
        'publisher_denied',
        'authorization',
        'Conversion access is disabled',
        403
      );
    const params = [this.digest(token), id ?? page * 25];
    const rows = (
      await this.db.query(
        `SELECT v.id,v.click_id,v.event_type,v.finalized_at,o.name AS offer,CASE WHEN a.earnings THEN v.publisher_payout ELSE NULL END AS payout
 FROM publisher_approved_conversions_v2 v JOIN publishers p ON p.id=v.publisher_id AND p.organization_id=v.organization_id JOIN publisher_accounts a ON a.publisher_id=p.id JOIN offers o ON o.id=v.offer_id AND o.organization_id=p.organization_id
 WHERE a.session_hash=$1 AND a.session_expires>NOW() AND a.status='active' AND p.status='active' AND a.conversions=true
 ${id ? 'AND v.id=$2' : 'ORDER BY v.finalized_at DESC,v.id DESC LIMIT 26 OFFSET $2'}`,
        params
      )
    ).rows.map(({ payout, ...row }) =>
      payout == null ? row : { ...row, payout: Number(payout).toFixed(2) }
    );
    if (id) {
      if (!rows.length) throw missing();
      return { conversion: rows[0] };
    }
    return { conversions: rows.slice(0, 25), more: rows.length > 25 };
  }
}
