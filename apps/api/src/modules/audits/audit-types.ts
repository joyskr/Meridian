export type AuditLogRecord = {
  id: string;
  organization_id: string;
  actor_user_id: string;
  actor_membership_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: Date;
};

export type AuditLogSortBy = 'created_at' | 'action' | 'entity_type' | 'entity_id';
export type AuditLogSortDirection = 'asc' | 'desc';

export type AuditLogListFilters = {
  action?: string;
  entityType?: string;
  actorUserId?: string;
  actorMembershipId?: string;
  createdAtGte?: Date;
  createdAtLt?: Date;
  sortBy: AuditLogSortBy;
  sortDirection: AuditLogSortDirection;
  page: number;
  pageSize: number;
};

