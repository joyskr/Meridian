'use client';

import { useEffect, useState } from 'react';
import type { AuditLogEntry, AuditLogResponse, AuditLogsResponse, CurrentOrganizationResponse } from '@meridian/contracts';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { PageHeader } from '../../components/PageHeader';
import { PaginationControls } from '../../components/PaginationControls';
import { SearchInput } from '../../components/SearchInput';
import { SectionCard } from '../../components/SectionCard';
import { apiFetch, getErrorMessage } from '../../lib/api';

type SessionResponse = {
  user: {
    email: string;
  };
};

type AuditSortBy = 'created_at' | 'action' | 'entity_type' | 'entity_id';
type AuditSortDirection = 'asc' | 'desc';
type PageSize = 10 | 25 | 50;

type AuditFilters = {
  action: string;
  entityType: string;
  actorUserId: string;
  actorMembershipId: string;
  startDate: string;
  endDate: string;
};

type AuditControls = {
  sortBy: AuditSortBy;
  sortDirection: AuditSortDirection;
  page: number;
  pageSize: PageSize;
};

const PAGE_SIZE_OPTIONS: PageSize[] = [10, 25, 50];
const DEFAULT_FILTERS: AuditFilters = {
  action: '',
  entityType: '',
  actorUserId: '',
  actorMembershipId: '',
  startDate: '',
  endDate: ''
};
const DEFAULT_CONTROLS: AuditControls = {
  sortBy: 'created_at',
  sortDirection: 'desc',
  page: 1,
  pageSize: 25
};

export function AuditClient() {
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [currentOrganization, setCurrentOrganization] = useState<CurrentOrganizationResponse | null>(null);
  const [filters, setFilters] = useState<AuditFilters>(DEFAULT_FILTERS);
  const [controls, setControls] = useState<AuditControls>(DEFAULT_CONTROLS);
  const [auditLogs, setAuditLogs] = useState<AuditLogsResponse | null>(null);
  const [selectedAuditLog, setSelectedAuditLog] = useState<AuditLogEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadAuditState();
  }, []);

  async function loadAuditState() {
    setLoading(true);
    setError(null);

    try {
      const [sessionResponse, currentResponse] = await Promise.all([
        apiFetch<SessionResponse>('/auth/session'),
        apiFetch<CurrentOrganizationResponse>('/organizations/current')
      ]);

      setSessionEmail(sessionResponse.user.email);
      setCurrentOrganization(currentResponse);

      if (!currentResponse.organization) {
        setAuditLogs(null);
        setSelectedAuditLog(null);
        return;
      }

      const logs = await fetchAuditLogs(DEFAULT_FILTERS, DEFAULT_CONTROLS);
      setAuditLogs(logs);
      setControls(syncControls(DEFAULT_CONTROLS, logs));
      setSelectedAuditLog(logs.audit_logs[0] ?? null);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function fetchAuditLogs(nextFilters: AuditFilters, nextControls: AuditControls) {
    return apiFetch<AuditLogsResponse>(`/audit-logs?${buildAuditQueryString(nextFilters, nextControls)}`);
  }

  async function reloadAuditLogs(nextFilters: AuditFilters, nextControls: AuditControls) {
    setSubmitting(true);
    setError(null);

    try {
      const logs = await fetchAuditLogs(nextFilters, nextControls);
      const syncedControls = syncControls(nextControls, logs);
      setFilters(nextFilters);
      setControls(syncedControls);
      setAuditLogs(logs);

      const selectedId = selectedAuditLog?.audit_log_id;
      if (!selectedId) {
        setSelectedAuditLog(logs.audit_logs[0] ?? null);
        return;
      }

      const matching = logs.audit_logs.find((log) => log.audit_log_id === selectedId);
      setSelectedAuditLog(matching ?? logs.audit_logs[0] ?? null);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function loadAuditDetail(auditLogId: string) {
    setDetailLoading(true);
    setError(null);

    try {
      const response = await apiFetch<AuditLogResponse>(`/audit-logs/${auditLogId}`);
      setSelectedAuditLog(response.audit_log);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <main className="page-shell">
      <PageHeader
        eyebrow="Phase 10.1"
        title="Audit trail"
        description={
          <p>
            Audit logs are append-only and read-only. Filter, sort, and page through the
            organization trail without introducing any mutation or restore flow.
          </p>
        }
      />

      <div className="panel-grid">
        <SectionCard title="Session" dense>
          {loading ? (
            <LoadingState label="Loading session..." />
          ) : (
            <>
              <p>{sessionEmail ?? 'No authenticated API session.'}</p>
              <p className="panel__muted">
                Current role: {currentOrganization?.membership?.role ?? 'No active organization'}
              </p>
            </>
          )}
        </SectionCard>

        <SectionCard title="Current organization" dense>
          {loading ? <LoadingState label="Loading organization..." /> : null}
          {!loading && currentOrganization?.organization ? (
            <div className="detail-list">
              <p>{currentOrganization.organization.name}</p>
              <p>Audit reads are limited to owner and admin memberships.</p>
            </div>
          ) : null}
          {!loading && !currentOrganization?.organization ? (
            <EmptyState
              title="No active organization"
              description="Select an organization before loading the tenant audit trail."
            />
          ) : null}
        </SectionCard>
      </div>

      <SectionCard
        title="Audit filters"
        actions={
          <div className="report-filter-actions">
            <button
              className="button"
              type="button"
              disabled={loading || submitting || !currentOrganization?.organization}
              onClick={() => void reloadAuditLogs(filters, { ...controls, page: 1 })}
            >
              Apply filters
            </button>
            <button
              className="button"
              type="button"
              disabled={loading || submitting}
              onClick={() => void reloadAuditLogs(DEFAULT_FILTERS, DEFAULT_CONTROLS)}
            >
              Reset filters
            </button>
          </div>
        }
      >
        <div className="report-filter-grid">
          <SearchInput
            label="Action"
            placeholder="billing_subscription_active"
            value={filters.action}
            disabled={loading || submitting}
            onChange={(value) => setFilters((current) => ({ ...current, action: value }))}
          />

          <SearchInput
            label="Entity type"
            placeholder="publisher"
            value={filters.entityType}
            disabled={loading || submitting}
            onChange={(value) => setFilters((current) => ({ ...current, entityType: value }))}
          />

          <SearchInput
            label="Actor user ID"
            placeholder="usr_..."
            value={filters.actorUserId}
            disabled={loading || submitting}
            onChange={(value) => setFilters((current) => ({ ...current, actorUserId: value }))}
          />

          <SearchInput
            label="Actor membership ID"
            placeholder="mbr_..."
            value={filters.actorMembershipId}
            disabled={loading || submitting}
            onChange={(value) =>
              setFilters((current) => ({
                ...current,
                actorMembershipId: value
              }))
            }
          />

          <label className="form-field">
            <span>Start date</span>
            <input
              className="text-input"
              type="date"
              value={filters.startDate}
              disabled={loading || submitting}
              onChange={(event) =>
                setFilters((current) => ({ ...current, startDate: event.target.value }))
              }
            />
          </label>

          <label className="form-field">
            <span>End date</span>
            <input
              className="text-input"
              type="date"
              value={filters.endDate}
              disabled={loading || submitting}
              onChange={(event) =>
                setFilters((current) => ({ ...current, endDate: event.target.value }))
              }
            />
          </label>

          <label className="form-field">
            <span>Page size</span>
            <select
              className="text-input"
              value={controls.pageSize}
              disabled={loading || submitting}
              onChange={(event) =>
                void reloadAuditLogs(filters, {
                  ...controls,
                  pageSize: Number.parseInt(event.target.value, 10) as PageSize,
                  page: 1
                })
              }
            >
              {PAGE_SIZE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>
      </SectionCard>

      <div className="panel-grid">
        <SectionCard title="Audit log list" description="Append-only list ordered by the active filters.">
          {loading ? <LoadingState label="Loading audit logs..." /> : null}
          {!loading && auditLogs && auditLogs.audit_logs.length === 0 ? (
            <EmptyState
              title="No audit logs"
              description="No audit logs match the current filter selection."
            />
          ) : null}
          {!loading && auditLogs && auditLogs.audit_logs.length > 0 ? (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      {[
                        ['created_at', 'Created'],
                        ['action', 'Action'],
                        ['entity_type', 'Entity type'],
                        ['entity_id', 'Entity ID']
                      ].map(([key, label]) => (
                        <th key={key}>
                          <button
                            className="table-sort"
                            type="button"
                            onClick={() =>
                              void reloadAuditLogs(filters, {
                                ...controls,
                                sortBy: key as AuditSortBy,
                                sortDirection:
                                  controls.sortBy === key && controls.sortDirection === 'asc'
                                    ? 'desc'
                                    : 'asc',
                                page: 1
                              })
                            }
                          >
                            <span>{label}</span>
                            <span className="table-sort__state">
                              {controls.sortBy === key
                                ? controls.sortDirection === 'asc'
                                  ? 'ASC'
                                  : 'DESC'
                                : 'SORT'}
                            </span>
                          </button>
                        </th>
                      ))}
                      <th>Actor</th>
                      <th>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.audit_logs.map((auditLog) => (
                      <tr key={auditLog.audit_log_id}>
                        <td>{formatDateTime(auditLog.created_at)}</td>
                        <td>{auditLog.action}</td>
                        <td>{auditLog.entity_type}</td>
                        <td>{auditLog.entity_id}</td>
                        <td>{auditLog.actor_membership_id}</td>
                        <td>
                          <button
                            className="button"
                            type="button"
                            disabled={detailLoading}
                            onClick={() => void loadAuditDetail(auditLog.audit_log_id)}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationControls
                page={auditLogs.pagination.page}
                totalPages={auditLogs.pagination.total_pages}
                totalRows={auditLogs.pagination.total_rows}
                pageSize={auditLogs.pagination.page_size}
                loading={loading}
                disabled={submitting}
                onPrevious={() =>
                  void reloadAuditLogs(filters, {
                    ...controls,
                    page: Math.max(1, controls.page - 1)
                  })
                }
                onNext={() =>
                  void reloadAuditLogs(filters, {
                    ...controls,
                    page: controls.page + 1
                  })
                }
              />
            </>
          ) : null}
        </SectionCard>

        <SectionCard title="Audit log detail">
          {detailLoading ? <LoadingState label="Loading detail..." /> : null}
          {!detailLoading && !selectedAuditLog ? (
            <EmptyState
              title="No audit row selected"
              description="Select an audit row to inspect the immutable detail."
            />
          ) : null}
          {!detailLoading && selectedAuditLog ? (
            <>
              <dl className="detail-list">
                <div>
                  <dt>Audit log ID</dt>
                  <dd>{selectedAuditLog.audit_log_id}</dd>
                </div>
                <div>
                  <dt>Action</dt>
                  <dd>{selectedAuditLog.action}</dd>
                </div>
                <div>
                  <dt>Entity type</dt>
                  <dd>{selectedAuditLog.entity_type}</dd>
                </div>
                <div>
                  <dt>Entity ID</dt>
                  <dd>{selectedAuditLog.entity_id}</dd>
                </div>
                <div>
                  <dt>Actor user ID</dt>
                  <dd>{selectedAuditLog.actor_user_id}</dd>
                </div>
                <div>
                  <dt>Actor membership ID</dt>
                  <dd>{selectedAuditLog.actor_membership_id}</dd>
                </div>
                <div>
                  <dt>Organization ID</dt>
                  <dd>{selectedAuditLog.organization_id}</dd>
                </div>
                <div>
                  <dt>Created at</dt>
                  <dd>{formatDateTime(selectedAuditLog.created_at)}</dd>
                </div>
              </dl>

              <div className="panel-grid">
                <SectionCard title="Before state" dense>
                  <pre className="code-block">{formatJson(selectedAuditLog.before_state)}</pre>
                </SectionCard>

                <SectionCard title="After state" dense>
                  <pre className="code-block">{formatJson(selectedAuditLog.after_state)}</pre>
                </SectionCard>
              </div>

              <SectionCard title="Metadata" dense>
                <pre className="code-block">{formatJson(selectedAuditLog.metadata)}</pre>
              </SectionCard>
            </>
          ) : null}
        </SectionCard>
      </div>

      {error ? <ErrorState message={error} /> : null}
    </main>
  );
}

function buildAuditQueryString(filters: AuditFilters, controls: AuditControls) {
  const params = new URLSearchParams();

  if (filters.action.trim()) {
    params.set('action', filters.action.trim());
  }

  if (filters.entityType.trim()) {
    params.set('entity_type', filters.entityType.trim());
  }

  if (filters.actorUserId.trim()) {
    params.set('actor_user_id', filters.actorUserId.trim());
  }

  if (filters.actorMembershipId.trim()) {
    params.set('actor_membership_id', filters.actorMembershipId.trim());
  }

  if (filters.startDate) {
    params.set('start_date', filters.startDate);
  }

  if (filters.endDate) {
    params.set('end_date', filters.endDate);
  }

  params.set('sort_by', controls.sortBy);
  params.set('sort_direction', controls.sortDirection);
  params.set('page', String(controls.page));
  params.set('page_size', String(controls.pageSize));

  return params.toString();
}

function syncControls(current: AuditControls, response: AuditLogsResponse): AuditControls {
  return {
    ...current,
    sortBy: response.sorting.sort_by,
    sortDirection: response.sorting.sort_direction,
    page: response.pagination.page,
    pageSize: response.pagination.page_size as PageSize
  };
}

function formatJson(value: unknown) {
  if (value == null) {
    return 'null';
  }

  return JSON.stringify(value, null, 2);
}

function formatDateTime(value: string) {
  return value.slice(0, 19).replace('T', ' ');
}
