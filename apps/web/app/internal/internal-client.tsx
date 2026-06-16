'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
import type {
  CurrentOrganizationResponse,
  InternalEntityType,
  InternalOrganizationListQuery,
  InternalOrganizationsResponse,
  InternalSearchEntityType,
  InternalSearchResponse,
  InternalSearchSortBy,
  InternalSortDirection,
  InternalUserListQuery,
  InternalUsersResponse
} from '@meridian/contracts';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { PageHeader } from '../../components/PageHeader';
import { PaginationControls } from '../../components/PaginationControls';
import { SearchInput } from '../../components/SearchInput';
import { SectionCard } from '../../components/SectionCard';
import { StatusBadge } from '../../components/StatusBadge';
import { TableToolbar } from '../../components/TableToolbar';
import { apiFetch, getErrorMessage } from '../../lib/api';

type SessionResponse = {
  user: {
    email: string;
  };
};

type PageSize = 5 | 10 | 25;
type DetailEntityOption = Exclude<InternalEntityType, never>;
type DetailResult = Record<string, unknown> | null;

const DETAIL_ENDPOINTS: Record<DetailEntityOption, string> = {
  organization: '/internal/organizations',
  user: '/internal/users',
  membership: '/internal/memberships',
  publisher: '/internal/publishers',
  advertiser: '/internal/advertisers',
  offer: '/internal/offers',
  offer_assignment: '/internal/offer-assignments',
  click: '/internal/clicks',
  conversion: '/internal/conversions',
  payout: '/internal/payouts',
  payout_batch: '/internal/payout-batches',
  payout_adjustment: '/internal/payout-adjustments',
  subscription: '/internal/subscriptions'
};

const SEARCH_ENTITY_OPTIONS: InternalSearchEntityType[] = [
  'all',
  'organization',
  'user',
  'membership',
  'publisher',
  'advertiser',
  'offer',
  'offer_assignment',
  'click',
  'conversion',
  'payout',
  'payout_batch',
  'payout_adjustment',
  'subscription'
];

const PAGE_SIZE_OPTIONS: PageSize[] = [5, 10, 25];

type SearchControls = {
  q: string;
  entityType: InternalSearchEntityType;
  sortBy: InternalSearchSortBy;
  sortDirection: InternalSortDirection;
  page: number;
  pageSize: PageSize;
};

type OrganizationControls = {
  q: string;
  sortBy: InternalOrganizationListQuery['sort_by'];
  sortDirection: InternalSortDirection;
  page: number;
  pageSize: PageSize;
};

type UserControls = {
  q: string;
  sortBy: InternalUserListQuery['sort_by'];
  sortDirection: InternalSortDirection;
  page: number;
  pageSize: PageSize;
};

const ORGANIZATION_SORT_OPTIONS: Array<NonNullable<OrganizationControls['sortBy']>> = ['name', 'created_at'];
const USER_SORT_OPTIONS: Array<NonNullable<UserControls['sortBy']>> = ['email', 'created_at'];

const DEFAULT_SEARCH_CONTROLS: SearchControls = {
  q: '',
  entityType: 'all',
  sortBy: 'display_label',
  sortDirection: 'asc',
  page: 1,
  pageSize: 10
};

const DEFAULT_ORGANIZATION_CONTROLS: OrganizationControls = {
  q: '',
  sortBy: 'name',
  sortDirection: 'asc',
  page: 1,
  pageSize: 10
};

const DEFAULT_USER_CONTROLS: UserControls = {
  q: '',
  sortBy: 'email',
  sortDirection: 'asc',
  page: 1,
  pageSize: 10
};

export function InternalClient() {
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [currentOrganization, setCurrentOrganization] = useState<CurrentOrganizationResponse | null>(null);
  const [searchControls, setSearchControls] = useState<SearchControls>(DEFAULT_SEARCH_CONTROLS);
  const [organizationControls, setOrganizationControls] =
    useState<OrganizationControls>(DEFAULT_ORGANIZATION_CONTROLS);
  const [userControls, setUserControls] = useState<UserControls>(DEFAULT_USER_CONTROLS);
  const [searchResponse, setSearchResponse] = useState<InternalSearchResponse | null>(null);
  const [organizationsResponse, setOrganizationsResponse] =
    useState<InternalOrganizationsResponse | null>(null);
  const [usersResponse, setUsersResponse] = useState<InternalUsersResponse | null>(null);
  const [detailEntityType, setDetailEntityType] = useState<DetailEntityOption>('organization');
  const [detailId, setDetailId] = useState('');
  const [detailResult, setDetailResult] = useState<DetailResult>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadInternalState();
  }, []);

  async function loadInternalState() {
    setLoading(true);
    setError(null);

    try {
      const [sessionResponse, currentResponse, organizations, users] = await Promise.allSettled([
        apiFetch<SessionResponse>('/auth/session'),
        apiFetch<CurrentOrganizationResponse>('/organizations/current'),
        fetchOrganizations(DEFAULT_ORGANIZATION_CONTROLS),
        fetchUsers(DEFAULT_USER_CONTROLS)
      ]);
      const sessionValue = unwrapSettled(sessionResponse);
      const organizationsValue = unwrapSettled(organizations);
      const usersValue = unwrapSettled(users);

      setSessionEmail(sessionValue.user.email);
      setCurrentOrganization(currentResponse.status === 'fulfilled' ? currentResponse.value : null);
      setOrganizationsResponse(organizationsValue);
      setUsersResponse(usersValue);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function fetchOrganizations(nextControls: OrganizationControls) {
    return apiFetch<InternalOrganizationsResponse>(
      `/internal/organizations?${buildListQueryString({
        q: nextControls.q,
        sortBy: nextControls.sortBy ?? 'name',
        sortDirection: nextControls.sortDirection,
        page: nextControls.page,
        pageSize: nextControls.pageSize
      })}`
    );
  }

  async function fetchUsers(nextControls: UserControls) {
    return apiFetch<InternalUsersResponse>(
      `/internal/users?${buildListQueryString({
        q: nextControls.q,
        sortBy: nextControls.sortBy ?? 'email',
        sortDirection: nextControls.sortDirection,
        page: nextControls.page,
        pageSize: nextControls.pageSize
      })}`
    );
  }

  async function fetchSearch(nextControls: SearchControls) {
    return apiFetch<InternalSearchResponse>(
      `/internal/search?${buildSearchQueryString({
        q: nextControls.q,
        entityType: nextControls.entityType,
        sortBy: nextControls.sortBy,
        sortDirection: nextControls.sortDirection,
        page: nextControls.page,
        pageSize: nextControls.pageSize
      })}`
    );
  }

  async function refreshOrganizations(nextControls: OrganizationControls) {
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetchOrganizations(nextControls);
      setOrganizationControls(syncOrganizationControls(nextControls, response));
      setOrganizationsResponse(response);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function refreshUsers(nextControls: UserControls) {
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetchUsers(nextControls);
      setUserControls(syncUserControls(nextControls, response));
      setUsersResponse(response);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function runSearch(nextControls: SearchControls) {
    if (!nextControls.q.trim()) {
      setSearchResponse(null);
      setSearchControls(nextControls);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetchSearch(nextControls);
      setSearchControls(syncSearchControls(nextControls, response));
      setSearchResponse(response);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function loadDetail() {
    if (!detailId.trim()) {
      setDetailResult(null);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await apiFetch<Record<string, unknown>>(
        `${DETAIL_ENDPOINTS[detailEntityType]}/${encodeURIComponent(detailId.trim())}`
      );
      setDetailResult(response);
    } catch (requestError) {
      setDetailResult(null);
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="page-shell">
      <PageHeader
        eyebrow="Phase 11.1"
        title="Internal operations"
        description={
          <p>
            Meridian-owned support lookups stay read-only, cross-tenant, and explicitly bounded.
            Search is discovery only. Exact lookup remains authoritative by immutable public ID.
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
                Current organization: {currentOrganization?.organization?.name ?? 'none selected'}
              </p>
            </>
          )}
        </SectionCard>

        <SectionCard title="Boundary" dense>
          <div className="detail-list">
            <p>
              <StatusBadge status="Platform Admin" tone="info" />
            </p>
            <p>No mutation UI. No exports. No impersonation. No tenant-context shortcuts.</p>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Global search" description="Search is discovery only. Exact public-ID lookup remains authoritative.">
        <TableToolbar
          search={
            <SearchInput
              label="Query"
              placeholder="Search by public ID, name, or email"
              value={searchControls.q}
              disabled={loading || submitting}
              onChange={(value) =>
                setSearchControls((current) => ({
                  ...current,
                  q: value
                }))
              }
            />
          }
          filters={
            <>
              <label className="form-field">
                <span>Entity</span>
                <select
                  className="text-input"
                  value={searchControls.entityType}
                  disabled={loading || submitting}
                  onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                    setSearchControls((current) => ({
                      ...current,
                      entityType: event.target.value as InternalSearchEntityType
                    }))
                  }
                >
                  {SEARCH_ENTITY_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {formatLabel(option)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field">
                <span>Sort</span>
                <select
                  className="text-input"
                  value={searchControls.sortBy}
                  disabled={loading || submitting}
                  onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                    setSearchControls((current) => ({
                      ...current,
                      sortBy: event.target.value as InternalSearchSortBy
                    }))
                  }
                >
                  <option value="display_label">display label</option>
                  <option value="entity_type">entity type</option>
                  <option value="public_id">public id</option>
                </select>
              </label>

              <label className="form-field">
                <span>Direction</span>
                <select
                  className="text-input"
                  value={searchControls.sortDirection}
                  disabled={loading || submitting}
                  onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                    setSearchControls((current) => ({
                      ...current,
                      sortDirection: event.target.value as InternalSortDirection
                    }))
                  }
                >
                  <option value="asc">asc</option>
                  <option value="desc">desc</option>
                </select>
              </label>

              <label className="form-field">
                <span>Page size</span>
                <select
                  className="text-input"
                  value={searchControls.pageSize}
                  disabled={loading || submitting}
                  onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                    setSearchControls((current) => ({
                      ...current,
                      pageSize: Number.parseInt(event.target.value, 10) as PageSize
                    }))
                  }
                >
                  {PAGE_SIZE_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            </>
          }
          actions={
            <button
              className="button"
              type="button"
              disabled={loading || submitting}
              onClick={() =>
                void runSearch({
                  ...searchControls,
                  page: 1
                })
              }
            >
              Search
            </button>
          }
        />

        <SearchResultsPanel
          response={searchResponse}
          loading={loading}
          submitting={submitting}
          controls={searchControls}
          onPreviousPage={() =>
            void runSearch({
              ...searchControls,
              page: Math.max(1, searchControls.page - 1)
            })
          }
          onNextPage={() =>
            void runSearch({
              ...searchControls,
              page: searchControls.page + 1
            })
          }
        />
      </SectionCard>

      <div className="panel-grid">
        <ListPanel
          title="Organizations"
          queryValue={organizationControls.q}
          sortBy={organizationControls.sortBy ?? 'name'}
          sortOptions={ORGANIZATION_SORT_OPTIONS}
          sortDirection={organizationControls.sortDirection}
          pageSize={organizationControls.pageSize}
          loading={loading}
          submitting={submitting}
          pagination={organizationsResponse?.pagination}
          onQueryChange={(value) =>
            setOrganizationControls((current) => ({
              ...current,
              q: value
            }))
          }
          onSortByChange={(value) =>
            setOrganizationControls((current) => ({
              ...current,
              sortBy: value as OrganizationControls['sortBy']
            }))
          }
          onSortDirectionChange={(value) =>
            setOrganizationControls((current) => ({
              ...current,
              sortDirection: value as InternalSortDirection
            }))
          }
          onPageSizeChange={(value) =>
            setOrganizationControls((current) => ({
              ...current,
              pageSize: value
            }))
          }
          onApply={() =>
            void refreshOrganizations({
              ...organizationControls,
              page: 1
            })
          }
          onPreviousPage={() =>
            void refreshOrganizations({
              ...organizationControls,
              page: Math.max(1, organizationControls.page - 1)
            })
          }
          onNextPage={() =>
            void refreshOrganizations({
              ...organizationControls,
              page: organizationControls.page + 1
            })
          }
          rows={
            organizationsResponse?.organizations.map((organization) => ({
              id: organization.organization_id,
              primary: organization.name,
              secondary: organization.created_at.slice(0, 10)
            })) ?? []
          }
        />

        <ListPanel
          title="Users"
          queryValue={userControls.q}
          sortBy={userControls.sortBy ?? 'email'}
          sortOptions={USER_SORT_OPTIONS}
          sortDirection={userControls.sortDirection}
          pageSize={userControls.pageSize}
          loading={loading}
          submitting={submitting}
          pagination={usersResponse?.pagination}
          onQueryChange={(value) =>
            setUserControls((current) => ({
              ...current,
              q: value
            }))
          }
          onSortByChange={(value) =>
            setUserControls((current) => ({
              ...current,
              sortBy: value as UserControls['sortBy']
            }))
          }
          onSortDirectionChange={(value) =>
            setUserControls((current) => ({
              ...current,
              sortDirection: value as InternalSortDirection
            }))
          }
          onPageSizeChange={(value) =>
            setUserControls((current) => ({
              ...current,
              pageSize: value
            }))
          }
          onApply={() =>
            void refreshUsers({
              ...userControls,
              page: 1
            })
          }
          onPreviousPage={() =>
            void refreshUsers({
              ...userControls,
              page: Math.max(1, userControls.page - 1)
            })
          }
          onNextPage={() =>
            void refreshUsers({
              ...userControls,
              page: userControls.page + 1
            })
          }
          rows={
            usersResponse?.users.map((user) => ({
              id: user.user_id,
              primary: user.email,
              secondary: user.email_verified ? 'verified' : 'not verified'
            })) ?? []
          }
        />
      </div>

      <SectionCard
        title="Exact ID lookup"
        actions={
          <button className="button" type="button" disabled={loading || submitting} onClick={() => void loadDetail()}>
            Load detail
          </button>
        }
      >
        <div className="report-filter-grid">
          <label className="form-field">
            <span>Entity type</span>
            <select
              className="text-input"
              value={detailEntityType}
              disabled={loading || submitting}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                setDetailEntityType(event.target.value as DetailEntityOption)
              }
            >
              {Object.keys(DETAIL_ENDPOINTS).map((option) => (
                <option key={option} value={option}>
                  {formatLabel(option)}
                </option>
              ))}
            </select>
          </label>

          <SearchInput
            label="Public ID"
            placeholder="org_..., usr_..., cnv_..."
            value={detailId}
            disabled={loading || submitting}
            onChange={setDetailId}
          />
        </div>

        {detailResult ? (
          <pre className="detail-json">{JSON.stringify(detailResult, null, 2)}</pre>
        ) : (
          <EmptyState
            title="No detail loaded"
            description="Load one exact public ID to inspect its bounded detail projection."
          />
        )}
      </SectionCard>

      {error ? <ErrorState message={error} /> : null}
    </main>
  );
}

function SearchResultsPanel(props: {
  response: InternalSearchResponse | null;
  loading: boolean;
  submitting: boolean;
  controls: SearchControls;
  onPreviousPage(): void;
  onNextPage(): void;
}) {
  if (props.loading) {
    return <LoadingState label="Loading search state..." />;
  }

  if (!props.response) {
    return (
      <EmptyState
        title="Search is discovery only"
        description="Enter a query to load bounded cross-tenant references."
      />
    );
  }

  return (
    <>
      {props.response.results.length === 0 ? (
        <EmptyState
          title="No matching references"
          description="No internal references match the active search selection."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Entity</th>
                <th>Public ID</th>
                <th>Label</th>
                <th>Summary</th>
              </tr>
            </thead>
            <tbody>
              {props.response.results.map((result) => (
                <tr key={`${result.entity_type}-${result.public_id}`}>
                  <td>{result.entity_type}</td>
                  <td>{result.public_id}</td>
                  <td>{result.display_label}</td>
                  <td>{result.summary?.text ?? 'n/a'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaginationControls
        page={props.response.pagination.page}
        totalPages={props.response.pagination.total_pages}
        totalRows={props.response.pagination.total_rows}
        pageSize={props.response.pagination.page_size}
        loading={props.loading}
        disabled={props.submitting}
        onPrevious={props.onPreviousPage}
        onNext={props.onNextPage}
      />
    </>
  );
}

function ListPanel(props: {
  title: string;
  queryValue: string;
  sortBy: string;
  sortOptions: string[];
  sortDirection: InternalSortDirection;
  pageSize: PageSize;
  loading: boolean;
  submitting: boolean;
  pagination: { page: number; total_pages: number; total_rows: number; page_size: number } | undefined;
  onQueryChange(value: string): void;
  onSortByChange(value: string): void;
  onSortDirectionChange(value: string): void;
  onPageSizeChange(value: PageSize): void;
  onApply(): void;
  onPreviousPage(): void;
  onNextPage(): void;
  rows: Array<{ id: string; primary: string; secondary: string }>;
}) {
  return (
    <SectionCard
      title={props.title}
      actions={
        <button
          className="button"
          type="button"
          disabled={props.loading || props.submitting}
          onClick={props.onApply}
        >
          Refresh
        </button>
      }
    >
      <TableToolbar
        search={
          <SearchInput
            value={props.queryValue}
            disabled={props.loading || props.submitting}
            onChange={props.onQueryChange}
          />
        }
        filters={
          <>
            <label className="form-field">
              <span>Sort by</span>
              <select
                className="text-input"
                value={props.sortBy}
                disabled={props.loading || props.submitting}
                onChange={(event: ChangeEvent<HTMLSelectElement>) => props.onSortByChange(event.target.value)}
              >
                {props.sortOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>Direction</span>
              <select
                className="text-input"
                value={props.sortDirection}
                disabled={props.loading || props.submitting}
                onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                  props.onSortDirectionChange(event.target.value)
                }
              >
                <option value="asc">asc</option>
                <option value="desc">desc</option>
              </select>
            </label>

            <label className="form-field">
              <span>Page size</span>
              <select
                className="text-input"
                value={props.pageSize}
                disabled={props.loading || props.submitting}
                onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                  props.onPageSizeChange(Number.parseInt(event.target.value, 10) as PageSize)
                }
              >
                {PAGE_SIZE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </>
        }
      />

      {props.rows.length === 0 ? (
        <EmptyState
          title="No rows available"
          description="No rows are available for the current selection."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Primary</th>
                <th>Secondary</th>
              </tr>
            </thead>
            <tbody>
              {props.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.id}</td>
                  <td>{row.primary}</td>
                  <td>{row.secondary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {props.pagination ? (
        <PaginationControls
          page={props.pagination.page}
          totalPages={props.pagination.total_pages}
          totalRows={props.pagination.total_rows}
          pageSize={props.pagination.page_size}
          loading={props.loading}
          disabled={props.submitting}
          onPrevious={props.onPreviousPage}
          onNext={props.onNextPage}
        />
      ) : null}
    </SectionCard>
  );
}

function buildSearchQueryString(config: {
  q: string;
  entityType: InternalSearchEntityType;
  sortBy: InternalSearchSortBy;
  sortDirection: InternalSortDirection;
  page: number;
  pageSize: number;
}) {
  const params = new URLSearchParams();
  params.set('q', config.q);
  params.set('entity_type', config.entityType);
  params.set('sort_by', config.sortBy);
  params.set('sort_direction', config.sortDirection);
  params.set('page', String(config.page));
  params.set('page_size', String(config.pageSize));
  return params.toString();
}

function buildListQueryString(config: {
  q?: string;
  sortBy: string;
  sortDirection: InternalSortDirection;
  page: number;
  pageSize: number;
}) {
  const params = new URLSearchParams();
  if (config.q) {
    params.set('q', config.q);
  }
  params.set('sort_by', config.sortBy);
  params.set('sort_direction', config.sortDirection);
  params.set('page', String(config.page));
  params.set('page_size', String(config.pageSize));
  return params.toString();
}

function syncSearchControls(current: SearchControls, response: InternalSearchResponse): SearchControls {
  return {
    ...current,
    page: response.pagination.page,
    pageSize: response.pagination.page_size as PageSize,
    sortBy: response.sorting.sort_by,
    sortDirection: response.sorting.sort_direction
  };
}

function syncOrganizationControls(
  current: OrganizationControls,
  response: InternalOrganizationsResponse
): OrganizationControls {
  return {
    ...current,
    page: response.pagination.page,
    pageSize: response.pagination.page_size as PageSize,
    sortBy: response.sorting.sort_by,
    sortDirection: response.sorting.sort_direction
  };
}

function syncUserControls(current: UserControls, response: InternalUsersResponse): UserControls {
  return {
    ...current,
    page: response.pagination.page,
    pageSize: response.pagination.page_size as PageSize,
    sortBy: response.sorting.sort_by,
    sortDirection: response.sorting.sort_direction
  };
}

function formatLabel(value: string) {
  return value.replace(/_/g, ' ');
}

function unwrapSettled<T>(result: PromiseSettledResult<T>) {
  if (result.status === 'rejected') {
    throw result.reason;
  }

  return result.value;
}
