import type { Database } from '../../platform/database/database.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { parseBody } from '../../platform/http/validation.js';
import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import {
  offerControls,
  assignmentControls,
  CampaignEngine,
  controlsObject,
} from './engine.js';
function allowed(actor: OrganizationActor, write = false) {
  if (
    !(
      write
        ? ['owner', 'admin', 'manager']
        : ['owner', 'admin', 'manager', 'analyst']
    ).includes(actor.membership.role)
  )
    throw new AppError(
      'campaign_forbidden',
      'authorization',
      'Insufficient campaign permissions',
      403
    );
}
export class CampaignManagement {
  constructor(private db: Database) {}
  async read(
    actor: OrganizationActor,
    kind: 'offers' | 'assignments',
    id: string
  ) {
    allowed(actor);
    const table = kind === 'offers' ? 'offers' : 'offer_assignments';
    const row = (
      await this.db.query(
        'SELECT id,controls FROM ' +
          table +
          ' WHERE organization_id=$1 AND id=$2',
        [actor.organizationId, id]
      )
    ).rows[0];
    if (!row)
      throw new AppError('not_found', 'not_found', 'Campaign not found', 404);
    const assignments =
      kind === 'assignments'
        ? [{ id }]
        : (
            await this.db.query(
              'SELECT id FROM offer_assignments WHERE organization_id=$1 AND offer_id=$2 ORDER BY id LIMIT 1',
              [actor.organizationId, id]
            )
          ).rows;
    const gate = assignments[0]
      ? await new CampaignEngine(this.db).traffic(assignments[0].id)
      : undefined;
    const denials = (
      await this.db.query(
        `SELECT d.reason,d.created_at FROM tracking_denials d JOIN offer_assignments a ON a.id=d.assignment_id AND a.organization_id=d.organization_id WHERE d.organization_id=$1 AND ${kind === 'offers' ? 'a.offer_id' : 'a.id'}=$2 ORDER BY d.created_at DESC LIMIT 10`,
        [actor.organizationId, id]
      )
    ).rows;
    return {
      settings:
        kind === 'offers'
          ? offerControls.parse(controlsObject(row.controls))
          : assignmentControls.parse(controlsObject(row.controls)),
      availability: gate?.reason ?? null,
      denials,
    };
  }
  async save(
    actor: OrganizationActor,
    kind: 'offers' | 'assignments',
    id: string,
    input: unknown
  ) {
    allowed(actor, true);

    await this.db.withTransaction(async (db) => {
      const entity = (
        await db.query(
          kind === 'offers'
            ? 'SELECT id,advertiser_id FROM offers WHERE organization_id=$1 AND id=$2'
            : 'SELECT a.id,o.advertiser_id,a.offer_id FROM offer_assignments a JOIN offers o ON o.id=a.offer_id WHERE a.organization_id=$1 AND a.id=$2',
          [actor.organizationId, id]
        )
      ).rows[0];
      if (!entity)
        throw new AppError('not_found', 'not_found', 'Campaign not found', 404);
      await db.query('SELECT id FROM advertisers WHERE id=$1 FOR UPDATE', [
        entity.advertiser_id,
      ]);
      await db.query('SELECT id FROM offers WHERE id=$1 FOR UPDATE', [
        kind === 'offers' ? id : entity.offer_id,
      ]);
      const table = kind === 'offers' ? 'offers' : 'offer_assignments';
      const old = (
        await db.query(
          'SELECT controls FROM ' + table + ' WHERE id=$1 FOR UPDATE',
          [id]
        )
      ).rows[0];
      const previous = controlsObject(old.controls);
      if (
        kind === 'offers' &&
        actor.membership.role === 'manager' &&
        Object.hasOwn(input as object, 'require_approval') &&
        (input as Record<string, unknown>).require_approval !==
          offerControls.parse(previous).require_approval
      )
        throw new AppError(
          'approval_policy_forbidden',
          'authorization',
          'Only owners and admins can change the approval requirement',
          403
        );
      const parsed =
        kind === 'offers'
          ? parseBody(offerControls, {
              ...controlsObject(old.controls),
              ...(input as Record<string, unknown>),
            })
          : parseBody(assignmentControls, {
              ...controlsObject(old.controls),
              ...(input as Record<string, unknown>),
            });
      await db.query(
        'UPDATE ' +
          table +
          ' SET controls=$3,updated_at=NOW() WHERE organization_id=$1 AND id=$2',
        [actor.organizationId, id, JSON.stringify(parsed)]
      );
      await db.query(
        'INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [
          createPublicId('aud'),
          actor.organizationId,
          actor.user.id,
          actor.membership.id,
          'campaign_controls_update',
          kind === 'offers' ? 'offer' : 'offer_assignment',
          id,
          JSON.stringify({ before: old.controls, after: parsed, metadata: {} }),
        ]
      );
    });
    return this.read(actor, kind, id);
  }
}
