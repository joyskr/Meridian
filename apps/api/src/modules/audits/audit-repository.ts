import type { Database } from '../../platform/database/database.js';
import type { AuditLogListFilters, AuditLogRecord } from './audit-types.js';

export class AuditRepository {
  constructor(private readonly database: Database) {}

  async listAuditLogs(organizationId: string, filters: AuditLogListFilters) {
    const { whereClause, values } = buildAuditWhereClause(organizationId, filters);
    const paginationValues = [...values, filters.pageSize, (filters.page - 1) * filters.pageSize];

    const countResult = await this.database.query<{ total_rows: string }>(
      `SELECT COUNT(*)::text AS total_rows
       FROM audit_logs
       ${whereClause}`,
      values
    );

    const result = await this.database.query<AuditLogRecord>(
      `SELECT id,
          organization_id,
          actor_user_id,
          actor_membership_id,
          action,
          entity_type,
          entity_id,
          details,
          created_at
       FROM audit_logs
       ${whereClause}
       ORDER BY ${sortColumn(filters.sortBy)} ${filters.sortDirection.toUpperCase()}, id ${filters.sortDirection.toUpperCase()}
       LIMIT $${values.length + 1}
       OFFSET $${values.length + 2}`,
      paginationValues
    );

    return {
      auditLogs: result.rows,
      totalRows: Number(countResult.rows[0]?.total_rows ?? 0)
    };
  }

  async findAuditLog(organizationId: string, auditLogId: string) {
    const result = await this.database.query<AuditLogRecord>(
      `SELECT id,
          organization_id,
          actor_user_id,
          actor_membership_id,
          action,
          entity_type,
          entity_id,
          details,
          created_at
       FROM audit_logs
       WHERE organization_id = $1
         AND id = $2
       LIMIT 1`,
      [organizationId, auditLogId]
    );

    return result.rows[0] ?? null;
  }
}

function buildAuditWhereClause(organizationId: string, filters: AuditLogListFilters) {
  const values: unknown[] = [organizationId];
  const whereClauses = ['organization_id = $1'];

  if (filters.action) {
    values.push(filters.action);
    whereClauses.push(`action = $${values.length}`);
  }

  if (filters.entityType) {
    values.push(filters.entityType);
    whereClauses.push(`entity_type = $${values.length}`);
  }

  if (filters.actorUserId) {
    values.push(filters.actorUserId);
    whereClauses.push(`actor_user_id = $${values.length}`);
  }

  if (filters.actorMembershipId) {
    values.push(filters.actorMembershipId);
    whereClauses.push(`actor_membership_id = $${values.length}`);
  }

  if (filters.createdAtGte) {
    values.push(filters.createdAtGte);
    whereClauses.push(`created_at >= $${values.length}`);
  }

  if (filters.createdAtLt) {
    values.push(filters.createdAtLt);
    whereClauses.push(`created_at < $${values.length}`);
  }

  return {
    whereClause: `WHERE ${whereClauses.join(' AND ')}`,
    values
  };
}

function sortColumn(sortBy: AuditLogListFilters['sortBy']) {
  switch (sortBy) {
    case 'action':
      return 'action';
    case 'entity_type':
      return 'entity_type';
    case 'entity_id':
      return 'entity_id';
    case 'created_at':
    default:
      return 'created_at';
  }
}

