export type AuditLogSortBy = 'created_at' | 'action' | 'entity_type' | 'entity_id';
export type AuditLogSortDirection = 'asc' | 'desc';

export type AuditLogState = Record<string, unknown> | null;

export type AuditLogEntry = {
  audit_log_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  actor_user_id: string;
  actor_membership_id: string;
  organization_id: string;
  before_state: AuditLogState;
  after_state: AuditLogState;
  metadata: AuditLogState;
  created_at: string;
};

export type AuditLogFilters = {
  action: string | null;
  entity_type: string | null;
  actor_user_id: string | null;
  actor_membership_id: string | null;
  start_date: string | null;
  end_date: string | null;
};

export type AuditLogSorting = {
  sort_by: AuditLogSortBy;
  sort_direction: AuditLogSortDirection;
};

export type AuditLogPagination = {
  page: number;
  page_size: number;
  total_rows: number;
  total_pages: number;
};

export type AuditLogsResponse = {
  audit_logs: AuditLogEntry[];
  filters: AuditLogFilters;
  sorting: AuditLogSorting;
  pagination: AuditLogPagination;
};

export type AuditLogResponse = {
  audit_log: AuditLogEntry;
};

export type AuditLogsQuery = {
  action?: string;
  entity_type?: string;
  actor_user_id?: string;
  actor_membership_id?: string;
  start_date?: string;
  end_date?: string;
  sort_by?: AuditLogSortBy;
  sort_direction?: AuditLogSortDirection;
  page?: number;
  page_size?: number;
};
