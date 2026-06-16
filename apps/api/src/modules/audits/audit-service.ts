import { AppError } from '../../platform/http/shared-error.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { AuditRepository } from './audit-repository.js';
import type { AuditLogRecord } from './audit-types.js';

export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  async listAuditLogs(
    actor: OrganizationActor,
    query: {
      action?: string;
      entity_type?: string;
      actor_user_id?: string;
      actor_membership_id?: string;
      start_date?: string;
      end_date?: string;
      sort_by: 'created_at' | 'action' | 'entity_type' | 'entity_id';
      sort_direction: 'asc' | 'desc';
      page: number;
      page_size: number;
    }
  ) {
    ensureAuditReadAllowed(actor);

    const createdAtGte = query.start_date ? parseStartDate(query.start_date) : undefined;
    const createdAtLt = query.end_date ? parseEndDateExclusive(query.end_date) : undefined;
    const { auditLogs, totalRows } = await this.repository.listAuditLogs(actor.organizationId, {
      action: query.action,
      entityType: query.entity_type,
      actorUserId: query.actor_user_id,
      actorMembershipId: query.actor_membership_id,
      createdAtGte,
      createdAtLt,
      sortBy: query.sort_by,
      sortDirection: query.sort_direction,
      page: query.page,
      pageSize: query.page_size
    });

    return {
      audit_logs: auditLogs.map(presentAuditLog),
      filters: {
        action: query.action ?? null,
        entity_type: query.entity_type ?? null,
        actor_user_id: query.actor_user_id ?? null,
        actor_membership_id: query.actor_membership_id ?? null,
        start_date: query.start_date ?? null,
        end_date: query.end_date ?? null
      },
      sorting: {
        sort_by: query.sort_by,
        sort_direction: query.sort_direction
      },
      pagination: {
        page: query.page,
        page_size: query.page_size,
        total_rows: totalRows,
        total_pages: totalRows === 0 ? 0 : Math.ceil(totalRows / query.page_size)
      }
    };
  }

  async getAuditLog(actor: OrganizationActor, auditLogId: string) {
    ensureAuditReadAllowed(actor);

    const auditLog = await this.repository.findAuditLog(actor.organizationId, auditLogId);

    if (!auditLog) {
      throw new AppError('audit_log_not_found', 'not_found', 'Audit log not found', 404);
    }

    return {
      audit_log: presentAuditLog(auditLog)
    };
  }
}

function ensureAuditReadAllowed(actor: OrganizationActor) {
  if (actor.membership.role === 'owner' || actor.membership.role === 'admin') {
    return;
  }

  throw new AppError(
    'audit_log_read_forbidden',
    'authorization',
    'Current membership cannot read audit logs',
    403
  );
}

function parseStartDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

function parseEndDateExclusive(value: string) {
  const startOfDay = new Date(`${value}T00:00:00.000Z`);
  return new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);
}

function presentAuditLog(auditLog: AuditLogRecord) {
  const details = parseAuditDetails(auditLog.details);

  return {
    audit_log_id: auditLog.id,
    action: auditLog.action,
    entity_type: auditLog.entity_type,
    entity_id: auditLog.entity_id,
    actor_user_id: auditLog.actor_user_id,
    actor_membership_id: auditLog.actor_membership_id,
    organization_id: auditLog.organization_id,
    before_state: details.beforeState,
    after_state: details.afterState,
    metadata: details.metadata,
    created_at: auditLog.created_at.toISOString()
  };
}

function parseAuditDetails(details: string) {
  let parsed: unknown;

  try {
    parsed = JSON.parse(details);
  } catch {
    return {
      beforeState: null,
      afterState: null,
      metadata: {
        raw_details: details
      }
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      beforeState: null,
      afterState: null,
      metadata: {
        value: parsed
      }
    };
  }

  const value = parsed as Record<string, unknown>;
  const explicitBefore = toObjectOrNull(value.before);
  const explicitAfter = toObjectOrNull(value.after);
  const previousSnapshot = toObjectOrNull(value.previous_snapshot);
  const nextSnapshot = toObjectOrNull(value.next_snapshot);
  const previousStatus =
    value.previous_status !== undefined ? { status: value.previous_status } : null;
  const nextStatus = value.next_status !== undefined ? { status: value.next_status } : null;

  const metadata = value.metadata;
  const rest = { ...value };
  delete rest.before;
  delete rest.after;
  delete rest.previous_snapshot;
  delete rest.next_snapshot;
  delete rest.previous_status;
  delete rest.next_status;
  delete rest.metadata;

  return {
    beforeState: explicitBefore ?? previousSnapshot ?? previousStatus,
    afterState: explicitAfter ?? nextSnapshot ?? nextStatus,
    metadata: buildMetadata(metadata, rest)
  };
}

function toObjectOrNull(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function buildMetadata(metadata: unknown, rest: Record<string, unknown>) {
  const normalizedMetadata =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? { ...(metadata as Record<string, unknown>) }
      : metadata !== undefined
        ? { value: metadata }
        : {};

  const merged = {
    ...normalizedMetadata,
    ...rest
  };

  return Object.keys(merged).length === 0 ? null : merged;
}
