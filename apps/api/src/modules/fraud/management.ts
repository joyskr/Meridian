import { z } from 'zod';
import type { Database, Queryable } from '../../platform/database/database.js';
import type { RuntimeConfig } from '../../platform/config/env.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import {
  readPolicy,
  policySchema,
  ipFingerprint,
  sourceFingerprint,
  overridesSchema,
  validatePolicyTree,
} from './policy.js';
export const policyBody = z
  .object({
    version: z.number().int().min(0),
    settings: z
      .record(z.string(), z.unknown())
      .refine(
        (settings) =>
          Object.keys(policySchema.shape).every((key) =>
            Object.hasOwn(settings, key)
          ),
        'Provide all policy fields'
      )
      .pipe(policySchema),
  })
  .strict();
export const blockBody = z
  .object({
    kind: z.enum(['ip', 'source']),
    value: z.string().trim().min(1).max(255),
    label: z.string().trim().min(1).max(100),
  })
  .strict();
function allow(actor: OrganizationActor, write = false) {
  if (
    !(
      write ? ['owner', 'admin'] : ['owner', 'admin', 'manager', 'analyst']
    ).includes(actor.membership.role)
  )
    throw new AppError(
      'fraud_forbidden',
      'authorization',
      'Insufficient fraud prevention permissions',
      403
    );
}
export class FraudManagement {
  constructor(
    private db: Database,
    private config: RuntimeConfig
  ) {}
  private async lock(db: Queryable, actor: OrganizationActor) {
    await db.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE', [
      actor.organizationId,
    ]);
  }
  private async audit(
    db: Queryable,
    actor: OrganizationActor,
    action: string,
    id: string,
    details: unknown
  ) {
    await db.query(
      'INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [
        createPublicId('aud'),
        actor.organizationId,
        actor.user.id,
        actor.membership.id,
        action,
        'fraud_policy',
        id,
        JSON.stringify(details),
      ]
    );
  }
  async read(actor: OrganizationActor) {
    allow(actor);
    return {
      ...(await readPolicy(this.db, actor.organizationId)),
      blocks: (
        await this.db.query(
          'SELECT id,kind,value,label,created_at FROM fraud_blocks WHERE organization_id=$1 ORDER BY created_at DESC,id LIMIT 200',
          [actor.organizationId]
        )
      ).rows,
      denials: (
        await this.db.query(
          "SELECT reason,COUNT(*)::int AS count FROM tracking_denials WHERE organization_id=$1 AND created_at >= $2 AND reason IN ('fraud_ip_blocked','fraud_source_blocked','fraud_automated_client') GROUP BY reason",
          [actor.organizationId, new Date(Date.now() - 86400000)]
        )
      ).rows,
    };
  }
  async save(actor: OrganizationActor, body: z.infer<typeof policyBody>) {
    allow(actor, true);
    await this.db.withTransaction(async (db) => {
      await this.lock(db, actor);
      const old = await readPolicy(db, actor.organizationId);
      if (old.version !== body.version)
        throw new AppError(
          'stale_policy',
          'conflict',
          'Policy changed. Refresh before saving.',
          409
        );
      await validatePolicyTree(db, actor.organizationId, body.settings);
      await db.query(
        'INSERT INTO fraud_policies(organization_id,settings,version) VALUES ($1,$2,$3) ON CONFLICT(organization_id) DO UPDATE SET settings=EXCLUDED.settings,version=EXCLUDED.version,updated_at=NOW()',
        [actor.organizationId, JSON.stringify(body.settings), old.version + 1]
      );
      await this.audit(
        db,
        actor,
        'fraud_policy_updated',
        actor.organizationId,
        {
          before: old,
          after: { settings: body.settings, version: old.version + 1 },
        }
      );
    });
    return this.read(actor);
  }
  async override(
    actor: OrganizationActor,
    kind: 'offers' | 'publishers',
    id: string,
    body?: { version: number; overrides: Record<string, unknown> }
  ) {
    allow(actor, !!body);
    const read = async (db: Queryable) => {
      const row = (
        await db.query(
          'SELECT id,fraud_overrides,fraud_version FROM ' +
            kind +
            ' WHERE organization_id=$1 AND id=$2',
          [actor.organizationId, id]
        )
      ).rows[0];
      if (!row)
        throw new AppError(
          'not_found',
          'not_found',
          'Policy target not found',
          404
        );
      return row;
    };
    if (body)
      await this.db.withTransaction(async (db) => {
        await this.lock(db, actor);
        const old = await read(db);
        if (old.fraud_version !== body.version)
          throw new AppError(
            'stale_policy',
            'conflict',
            'Policy changed. Refresh before saving.',
            409
          );
        const overrides = overridesSchema.parse(body.overrides),
          base = await readPolicy(db, actor.organizationId);
        await validatePolicyTree(db, actor.organizationId, base.settings, {
          kind,
          id,
          overrides,
        });
        await db.query(
          'UPDATE ' +
            kind +
            ' SET fraud_overrides=$3,fraud_version=fraud_version+1 WHERE organization_id=$1 AND id=$2',
          [actor.organizationId, id, JSON.stringify(overrides)]
        );
        await this.audit(db, actor, 'fraud_override_updated', id, {
          before: old,
          after: { kind, overrides, version: body.version + 1 },
        });
      });
    const row = await read(this.db),
      base = await readPolicy(this.db, actor.organizationId);
    return {
      id,
      kind,
      version: row.fraud_version,
      overrides:
        typeof row.fraud_overrides === 'string'
          ? JSON.parse(row.fraud_overrides)
          : row.fraud_overrides,
      inherited: base.settings,
      agency_version: base.version,
    };
  }
  async effective(actor: OrganizationActor, id: string) {
    allow(actor);
    return readPolicy(this.db, actor.organizationId, id);
  }
  async add(actor: OrganizationActor, body: z.infer<typeof blockBody>) {
    allow(actor, true);
    const fingerprint =
      body.kind === 'ip'
        ? ipFingerprint(body.value, this.config.sessionSecret)
        : sourceFingerprint(body.value);
    if (!fingerprint)
      throw new AppError(
        'invalid_ip',
        'validation',
        'Use an exact IPv4 or IPv6 address without a CIDR suffix.',
        400
      );
    await this.db.withTransaction(async (db) => {
      await this.lock(db, actor);
      const rows = (
        await db.query(
          'SELECT id,kind,fingerprint FROM fraud_blocks WHERE organization_id=$1',
          [actor.organizationId]
        )
      ).rows;
      if (
        rows.some((r) => r.kind === body.kind && r.fingerprint === fingerprint)
      )
        throw new AppError(
          'duplicate_rule',
          'conflict',
          'This rule already exists.',
          409
        );
      if (rows.length >= 200)
        throw new AppError(
          'rule_limit',
          'conflict',
          'Remove an existing rule before adding more than 200 rules.',
          409
        );
      const id = createPublicId('frb');
      await db.query(
        'INSERT INTO fraud_blocks(id,organization_id,kind,fingerprint,value,label) VALUES ($1,$2,$3,$4,$5,$6)',
        [
          id,
          actor.organizationId,
          body.kind,
          fingerprint,
          body.kind === 'source' ? body.value : null,
          body.label,
        ]
      );
      await this.audit(db, actor, 'fraud_block_added', id, {
        after: {
          kind: body.kind,
          label: body.label,
          source: body.kind === 'source' ? body.value : null,
        },
      });
    });
    return this.read(actor);
  }
  async remove(actor: OrganizationActor, id: string) {
    allow(actor, true);
    await this.db.withTransaction(async (db) => {
      await this.lock(db, actor);
      const old = (
        await db.query(
          'SELECT kind,label,value FROM fraud_blocks WHERE organization_id=$1 AND id=$2',
          [actor.organizationId, id]
        )
      ).rows[0];
      if (!old)
        throw new AppError('not_found', 'not_found', 'Rule not found.', 404);
      await db.query(
        'DELETE FROM fraud_blocks WHERE organization_id=$1 AND id=$2',
        [actor.organizationId, id]
      );
      await this.audit(db, actor, 'fraud_block_removed', id, { before: old });
    });
    return this.read(actor);
  }
}
