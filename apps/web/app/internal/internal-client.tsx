'use client';

import {
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import type {
  InternalEntityType,
  InternalOrganizationListQuery,
  InternalOrganizationsResponse,
  InternalSearchEntityType,
  InternalSearchResponse,
  InternalSearchSortBy,
  InternalSortDirection,
  InternalSubscriptionDetailResponse,
  InternalUserListQuery,
  InternalUsersResponse,
} from '@meridian/contracts';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { PageHeader } from '../../components/PageHeader';
import { PaginationControls } from '../../components/PaginationControls';
import { SearchInput } from '../../components/SearchInput';
import { SectionCard } from '../../components/SectionCard';
import { StatCard } from '../../components/StatCard';
import Link from 'next/link';
import {
  Search,
  CreditCard,
  ArrowUpRight,
  Building2,
  Users,
} from 'lucide-react';
import { TableToolbar } from '../../components/TableToolbar';
import { apiFetch, getErrorMessage } from '../../lib/api';

export type InternalOpsSection =
  | 'overview'
  | 'organizations'
  | 'users'
  | 'subscriptions'
  | 'support'
  | 'investigations'
  | 'audit'
  | 'jobs'
  | 'email-deliveries'
  | 'feature-flags'
  | 'configuration'
  | 'system-health';

type PageSize = 5 | 10 | 25;
type DetailEntityOption = Exclude<InternalEntityType, never>;
type DetailResult = Record<string, unknown> | null;

type SectionMeta = {
  eyebrow: string;
  title: string;
  description: ReactNode;
};

const SECTION_META: Record<InternalOpsSection, SectionMeta> = {
  overview: {
    eyebrow: 'Platform Ops',
    title: 'Overview',
    description: (
      <p>
        Find accounts, check subscriptions and investigate activity across
        organizations.
      </p>
    ),
  },
  organizations: {
    eyebrow: 'Core',
    title: 'Organizations',
    description: (
      <p>Search and inspect organization records from the ops console.</p>
    ),
  },
  users: {
    eyebrow: 'Core',
    title: 'Users',
    description: (
      <p>Search and inspect global user identities and verification state.</p>
    ),
  },
  subscriptions: {
    eyebrow: 'Core',
    title: 'Subscriptions',
    description: (
      <p>Look up subscription state, plan assignment, and renewal timing.</p>
    ),
  },
  support: {
    eyebrow: 'Operations',
    title: 'Support',
    description: (
      <p>Operator-assisted support landing area for case notes and handoffs.</p>
    ),
  },
  investigations: {
    eyebrow: 'Operations',
    title: 'Investigations',
    description: (
      <p>
        Cross-tenant search and exact-ID inspection for support and diagnostics.
      </p>
    ),
  },
  audit: {
    eyebrow: 'Security',
    title: 'Internal Audit',
    description: (
      <p>Privileged-access review surface and investigation context.</p>
    ),
  },
  jobs: {
    eyebrow: 'Infrastructure',
    title: 'Jobs',
    description: (
      <p>Operational queue visibility and background task monitoring.</p>
    ),
  },
  'email-deliveries': {
    eyebrow: 'Infrastructure',
    title: 'Email Deliveries',
    description: (
      <p>
        Trace verification and reset delivery events without exposing raw
        tokens.
      </p>
    ),
  },
  'feature-flags': {
    eyebrow: 'Infrastructure',
    title: 'Feature Flags',
    description: <p>Track rollout toggles and safe operational switches.</p>,
  },
  configuration: {
    eyebrow: 'Infrastructure',
    title: 'Configuration',
    description: (
      <p>View core system configuration and deployment boundaries.</p>
    ),
  },
  'system-health': {
    eyebrow: 'Infrastructure',
    title: 'System Health',
    description: (
      <p>
        High-level runtime health, service availability, and platform status.
      </p>
    ),
  },
};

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
  subscription: '/internal/subscriptions',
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
  'subscription',
];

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

const DEFAULT_SEARCH_CONTROLS: SearchControls = {
  q: '',
  entityType: 'all',
  sortBy: 'display_label',
  sortDirection: 'asc',
  page: 1,
  pageSize: 10,
};

const DEFAULT_ORGANIZATION_CONTROLS: OrganizationControls = {
  q: '',
  sortBy: 'name',
  sortDirection: 'asc',
  page: 1,
  pageSize: 10,
};

const DEFAULT_USER_CONTROLS: UserControls = {
  q: '',
  sortBy: 'email',
  sortDirection: 'asc',
  page: 1,
  pageSize: 10,
};

export function InternalClient({ section }: { section: InternalOpsSection }) {
  const meta = SECTION_META[section];
  const needsDirectoryState =
    section === 'overview' ||
    section === 'organizations' ||
    section === 'users' ||
    section === 'investigations';
  const [searchControls, setSearchControls] = useState<SearchControls>(
    DEFAULT_SEARCH_CONTROLS
  );
  const [organizationControls, setOrganizationControls] =
    useState<OrganizationControls>(DEFAULT_ORGANIZATION_CONTROLS);
  const [userControls, setUserControls] = useState<UserControls>(
    DEFAULT_USER_CONTROLS
  );
  const [searchResponse, setSearchResponse] =
    useState<InternalSearchResponse | null>(null);
  const [organizationsResponse, setOrganizationsResponse] =
    useState<InternalOrganizationsResponse | null>(null);
  const [usersResponse, setUsersResponse] =
    useState<InternalUsersResponse | null>(null);
  const [detailEntityType, setDetailEntityType] = useState<DetailEntityOption>(
    section === 'users'
      ? 'user'
      : section === 'subscriptions'
        ? 'subscription'
        : 'organization'
  );
  const [detailId, setDetailId] = useState('');
  const [detailResult, setDetailResult] = useState<DetailResult>(null);
  const [subscriptionResponse, setSubscriptionResponse] =
    useState<InternalSubscriptionDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const overviewCounts = useMemo(
    () => ({
      organizations: organizationsResponse?.pagination.total_rows ?? 0,
      users: usersResponse?.pagination.total_rows ?? 0,
    }),
    [organizationsResponse, usersResponse]
  );

  useEffect(() => {
    void loadSectionState();
  }, [section]);

  async function loadSectionState() {
    setLoading(true);
    setError(null);

    try {
      if (needsDirectoryState) {
        const requests: Array<
          Promise<InternalOrganizationsResponse | InternalUsersResponse>
        > = [];

        if (
          section === 'overview' ||
          section === 'organizations' ||
          section === 'investigations'
        ) {
          requests.push(fetchOrganizations(DEFAULT_ORGANIZATION_CONTROLS));
        }

        if (
          section === 'overview' ||
          section === 'users' ||
          section === 'investigations'
        ) {
          requests.push(fetchUsers(DEFAULT_USER_CONTROLS));
        }

        const results = await Promise.all(requests);
        const organizationResult = results.find(
          (value) => 'organizations' in value
        ) as InternalOrganizationsResponse | undefined;
        const userResult = results.find((value) => 'users' in value) as
          | InternalUsersResponse
          | undefined;

        if (organizationResult) {
          setOrganizationsResponse(organizationResult);
        }

        if (userResult) {
          setUsersResponse(userResult);
        }
      }

      if (section === 'subscriptions') {
        setSubscriptionResponse(null);
      }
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
        pageSize: nextControls.pageSize,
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
        pageSize: nextControls.pageSize,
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
        pageSize: nextControls.pageSize,
      })}`
    );
  }

  async function loadDetail(id = detailId) {
    setDetailId(id);
    setDetailResult(null);
    if (!id.trim()) {
      setDetailResult(null);
      setSubscriptionResponse(null);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      if (detailEntityType === 'subscription' && section === 'subscriptions') {
        const response = await apiFetch<InternalSubscriptionDetailResponse>(
          `${DETAIL_ENDPOINTS.subscription}/${encodeURIComponent(id.trim())}`
        );
        setSubscriptionResponse(response);
        setDetailResult(response as unknown as Record<string, unknown>);
      } else {
        const response = await apiFetch<Record<string, unknown>>(
          `${DETAIL_ENDPOINTS[detailEntityType]}/${encodeURIComponent(id.trim())}`
        );
        setDetailResult(response);
      }
    } catch (requestError) {
      setDetailResult(null);
      setSubscriptionResponse(null);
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

  if (section === 'overview') {
    return (
      <section className="finance">
        <PageHeader
          eyebrow={meta.eyebrow}
          title={meta.title}
          description={meta.description}
        />

        <div className="panel-grid">
          <StatCard
            label="Organizations"
            value={
              loading || error
                ? '—'
                : overviewCounts.organizations.toLocaleString()
            }
            detail={
              <>
                <Building2 size={17} /> Browse organizations{' '}
                <ArrowUpRight size={15} />
              </>
            }
            href="/internal/organizations"
          />
          <StatCard
            label="Users"
            value={
              loading || error ? '—' : overviewCounts.users.toLocaleString()
            }
            detail={
              <>
                <Users size={17} /> Browse users <ArrowUpRight size={15} />
              </>
            }
            href="/internal/users"
          />
        </div>
        <SectionCard title="Quick actions">
          <Link className="opsShortcut" href="/internal/investigations">
            <Search size={20} /> Search across organizations{' '}
            <ArrowUpRight size={16} />
          </Link>
          <Link className="opsShortcut" href="/internal/subscriptions">
            <CreditCard size={20} /> Look up a subscription{' '}
            <ArrowUpRight size={16} />
          </Link>
        </SectionCard>
        {error ? <ErrorState message={error} /> : null}
      </section>
    );
  }

  if (
    section === 'support' ||
    section === 'audit' ||
    section === 'jobs' ||
    section === 'email-deliveries' ||
    section === 'feature-flags' ||
    section === 'configuration' ||
    section === 'system-health'
  ) {
    return (
      <section className="finance">
        <PageHeader
          eyebrow={meta.eyebrow}
          title={meta.title}
          description={meta.description}
        />
        <SectionCard title="Coming soon">
          <p>{meta.title} is not available yet.</p>
          <Link href="/internal">Return to overview →</Link>
        </SectionCard>
      </section>
    );
  }

  if (section === 'subscriptions') {
    return (
      <section className="finance">
        <PageHeader
          eyebrow={meta.eyebrow}
          title={meta.title}
          description={meta.description}
        />

        <SectionCard
          title="Subscription lookup"
          description="Search by immutable subscription ID."
        >
          <div className="report-filter-grid">
            <SearchInput
              label="Subscription ID"
              placeholder="sub_..."
              value={detailId}
              disabled={loading || submitting}
              onChange={setDetailId}
            />
            <div className="form-actions">
              <button
                className="button button--primary"
                type="button"
                disabled={loading || submitting}
                onClick={() => void loadDetail()}
              >
                Load subscription
              </button>
            </div>
          </div>

          {subscriptionResponse ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Plan</th>
                    <th>Status</th>
                    <th>Trial Expiry</th>
                    <th>Renewal Date</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{subscriptionResponse.subscription.plan.name}</td>
                    <td>{subscriptionResponse.subscription.status}</td>
                    <td>
                      {subscriptionResponse.subscription.trial_ends_at ?? 'n/a'}
                    </td>
                    <td>
                      {subscriptionResponse.subscription
                        .current_period_ends_at ?? 'n/a'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No subscription loaded"
              description="Enter a subscription ID to inspect the organization, plan, and renewal timing."
            />
          )}
        </SectionCard>

        {error ? <ErrorState message={error} /> : null}
      </section>
    );
  }

  if (section === 'organizations') {
    return (
      <section className="finance">
        <PageHeader
          eyebrow={meta.eyebrow}
          title={meta.title}
          description={meta.description}
        />

        <SectionCard
          title="Organization directory"
          description="Search by name and sort the results."
        >
          <TableToolbar
            search={
              <SearchInput
                label="Query"
                placeholder="Search organizations"
                value={organizationControls.q}
                disabled={loading || submitting}
                onChange={(value) =>
                  setOrganizationControls((current) => ({
                    ...current,
                    q: value,
                  }))
                }
              />
            }
            filters={
              <>
                <label className="form-field">
                  <span>Sort</span>
                  <select
                    className="text-input"
                    value={organizationControls.sortBy ?? 'name'}
                    disabled={loading || submitting}
                    onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                      setOrganizationControls((current) => ({
                        ...current,
                        sortBy: event.target
                          .value as OrganizationControls['sortBy'],
                      }))
                    }
                  >
                    <option value="name">name</option>
                    <option value="created_at">created date</option>
                  </select>
                </label>

                <label className="form-field">
                  <span>Direction</span>
                  <select
                    className="text-input"
                    value={organizationControls.sortDirection}
                    disabled={loading || submitting}
                    onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                      setOrganizationControls((current) => ({
                        ...current,
                        sortDirection: event.target
                          .value as InternalSortDirection,
                      }))
                    }
                  >
                    <option value="asc">asc</option>
                    <option value="desc">desc</option>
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
                  void refreshOrganizations({
                    ...organizationControls,
                    page: 1,
                  })
                }
              >
                Apply filters
              </button>
            }
          />

          <ListPanel
            loading={loading}
            submitting={submitting}
            response={organizationsResponse}
            rows={
              organizationsResponse?.organizations.map((organization) => ({
                id: organization.organization_id,
                primary: organization.name,
                secondary: `Updated ${formatDate(organization.updated_at)}`,
              })) ?? []
            }
            pagination={organizationsResponse?.pagination}
            onPreviousPage={() =>
              void refreshOrganizations({
                ...organizationControls,
                page: Math.max(1, organizationControls.page - 1),
              })
            }
            onNextPage={() =>
              void refreshOrganizations({
                ...organizationControls,
                page: organizationControls.page + 1,
              })
            }
            onInspect={(id) => void loadDetail(id)}
          />
        </SectionCard>

        <SectionCard
          title="Organization detail"
          description="Enter an organization ID to review its records."
        >
          <div className="report-filter-grid">
            <SearchInput
              label="Organization ID"
              placeholder="org_..."
              value={detailId}
              disabled={loading || submitting}
              onChange={setDetailId}
            />
            <div className="form-actions">
              <button
                className="button button--primary"
                type="button"
                disabled={loading || submitting}
                onClick={() => void loadDetail()}
              >
                Load organization
              </button>
            </div>
          </div>
          {detailResult ? (
            <pre tabIndex={-1} ref={focusResult} className="detail-json">
              {JSON.stringify(detailResult, null, 2)}
            </pre>
          ) : (
            <EmptyState
              title="No organization loaded"
              description="Load one organization ID to inspect its details."
            />
          )}
        </SectionCard>

        {error ? <ErrorState message={error} /> : null}
      </section>
    );
  }

  if (section === 'users') {
    return (
      <section className="finance">
        <PageHeader
          eyebrow={meta.eyebrow}
          title={meta.title}
          description={meta.description}
        />

        <SectionCard
          title="Global users"
          description="Search and inspect Meridian users across tenant boundaries."
        >
          <ListPanel
            loading={loading}
            submitting={submitting}
            response={usersResponse}
            rows={
              usersResponse?.users.map((user) => ({
                id: user.user_id,
                primary: user.email,
                secondary: user.email_verified ? 'verified' : 'not verified',
              })) ?? []
            }
            pagination={usersResponse?.pagination}
            onPreviousPage={() =>
              void refreshUsers({
                ...userControls,
                page: Math.max(1, userControls.page - 1),
              })
            }
            onNextPage={() =>
              void refreshUsers({
                ...userControls,
                page: userControls.page + 1,
              })
            }
            onInspect={(id) => void loadDetail(id)}
            onRefresh={() => void refreshUsers({ ...userControls, page: 1 })}
          />
        </SectionCard>

        <SectionCard
          title="User detail"
          description="Open a user record by public ID."
        >
          <div className="report-filter-grid">
            <SearchInput
              label="User ID"
              placeholder="usr_..."
              value={detailId}
              disabled={loading || submitting}
              onChange={setDetailId}
            />
            <div className="form-actions">
              <button
                className="button button--primary"
                type="button"
                disabled={loading || submitting}
                onClick={() => void loadDetail()}
              >
                Load user
              </button>
            </div>
          </div>
          {detailResult ? (
            <pre tabIndex={-1} ref={focusResult} className="detail-json">
              {JSON.stringify(detailResult, null, 2)}
            </pre>
          ) : (
            <EmptyState
              title="No user loaded"
              description="Load one user ID to inspect its details."
            />
          )}
        </SectionCard>

        {error ? <ErrorState message={error} /> : null}
      </section>
    );
  }

  if (section === 'investigations') {
    return (
      <section className="finance">
        <PageHeader
          eyebrow={meta.eyebrow}
          title={meta.title}
          description={meta.description}
        />

        <SectionCard
          title="Cross-tenant search"
          description="Discovery only. Exact public-ID lookup remains authoritative."
        >
          <TableToolbar
            search={
              <SearchInput
                label="Query"
                placeholder="Search by public ID, name, or email"
                value={searchControls.q}
                disabled={loading || submitting}
                onChange={(value) =>
                  setSearchControls((current) => ({ ...current, q: value }))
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
                        entityType: event.target
                          .value as InternalSearchEntityType,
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
                        sortBy: event.target.value as InternalSearchSortBy,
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
                        sortDirection: event.target
                          .value as InternalSortDirection,
                      }))
                    }
                  >
                    <option value="asc">asc</option>
                    <option value="desc">desc</option>
                  </select>
                </label>
              </>
            }
            actions={
              <button
                className="button button--primary"
                type="button"
                disabled={loading || submitting}
                onClick={() => void runSearch({ ...searchControls, page: 1 })}
              >
                Search
              </button>
            }
          />

          {searchResponse ? (
            searchResponse.results.length > 0 ? (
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
                    {searchResponse.results.map((result) => (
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
            ) : (
              <EmptyState
                title="No matching references"
                description="No internal references match the active search selection."
              />
            )
          ) : (
            <EmptyState
              title="Search is discovery only"
              description="Enter a query to load matching records."
            />
          )}

          {searchResponse ? (
            <PaginationControls
              page={searchResponse.pagination.page}
              totalPages={searchResponse.pagination.total_pages}
              totalRows={searchResponse.pagination.total_rows}
              pageSize={searchResponse.pagination.page_size}
              loading={loading}
              disabled={submitting}
              onPrevious={() =>
                void runSearch({
                  ...searchControls,
                  page: Math.max(1, searchControls.page - 1),
                })
              }
              onNext={() =>
                void runSearch({
                  ...searchControls,
                  page: searchControls.page + 1,
                })
              }
            />
          ) : null}
        </SectionCard>

        <div className="panel-grid">
          <SectionCard title="Organizations" dense>
            <ListPanel
              loading={loading}
              submitting={submitting}
              response={organizationsResponse}
              rows={
                organizationsResponse?.organizations.map((organization) => ({
                  id: organization.organization_id,
                  primary: organization.name,
                  secondary: `Updated ${formatDate(organization.updated_at)}`,
                })) ?? []
              }
              pagination={organizationsResponse?.pagination}
              onPreviousPage={() =>
                void refreshOrganizations({
                  ...organizationControls,
                  page: Math.max(1, organizationControls.page - 1),
                })
              }
              onNextPage={() =>
                void refreshOrganizations({
                  ...organizationControls,
                  page: organizationControls.page + 1,
                })
              }
              onRefresh={() =>
                void refreshOrganizations({ ...organizationControls, page: 1 })
              }
            />
          </SectionCard>

          <SectionCard title="Users" dense>
            <ListPanel
              loading={loading}
              submitting={submitting}
              response={usersResponse}
              rows={
                usersResponse?.users.map((user) => ({
                  id: user.user_id,
                  primary: user.email,
                  secondary: user.email_verified ? 'verified' : 'not verified',
                })) ?? []
              }
              pagination={usersResponse?.pagination}
              onPreviousPage={() =>
                void refreshUsers({
                  ...userControls,
                  page: Math.max(1, userControls.page - 1),
                })
              }
              onNextPage={() =>
                void refreshUsers({
                  ...userControls,
                  page: userControls.page + 1,
                })
              }
              onRefresh={() => void refreshUsers({ ...userControls, page: 1 })}
            />
          </SectionCard>
        </div>

        <SectionCard
          title="Exact ID lookup"
          description="Select an entity type and inspect one record at a time."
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
            <div className="form-actions">
              <button
                className="button button--primary"
                type="button"
                disabled={loading || submitting}
                onClick={() => void loadDetail()}
              >
                Load detail
              </button>
            </div>
          </div>

          {detailResult ? (
            <pre tabIndex={-1} ref={focusResult} className="detail-json">
              {JSON.stringify(detailResult, null, 2)}
            </pre>
          ) : (
            <EmptyState
              title="No detail loaded"
              description="Load one exact public ID to inspect its details."
            />
          )}
        </SectionCard>

        {error ? <ErrorState message={error} /> : null}
      </section>
    );
  }

  return (
    <section className="finance">
      <PageHeader
        eyebrow={meta.eyebrow}
        title={meta.title}
        description={meta.description}
      />
      <SectionCard
        title="Console surface"
        description="This area is reserved for the operator workflow and will expand as additional operational data becomes available."
      >
        <div className="detail-list">
          <p>
            Navigation, typography, and shell structure are already aligned to a
            dedicated ops experience.
          </p>
          <p>
            Shared backend, shared auth, shared session, and shared database
            remain intact.
          </p>
        </div>
      </SectionCard>
    </section>
  );
}

function focusResult(element: HTMLPreElement | null) {
  element?.focus();
}
function ListPanel(props: {
  loading: boolean;
  submitting: boolean;
  response: InternalOrganizationsResponse | InternalUsersResponse | null;
  rows: Array<{ id: string; primary: string; secondary: string }>;
  pagination:
    | {
        page: number;
        total_pages: number;
        total_rows: number;
        page_size: number;
      }
    | undefined;
  onPreviousPage(): void;
  onNextPage(): void;
  onInspect?(id: string): void;
  onRefresh?(): void;
}) {
  return (
    <div className="ops-directory">
      <div className="ops-directory__header">
        <div className="ops-directory__meta">
          <span className="ops-directory__count">
            {props.pagination?.total_rows ?? 0} records
          </span>
        </div>
        {props.onRefresh && (
          <button
            className="button"
            type="button"
            disabled={props.loading || props.submitting}
            onClick={props.onRefresh}
          >
            Refresh
          </button>
        )}
      </div>

      {props.loading ? (
        <LoadingState label="Loading records..." />
      ) : props.rows.length === 0 ? (
        <EmptyState
          title="No rows available"
          description="No rows are available for the current selection."
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>
                  {props.response && 'users' in props.response
                    ? 'Email'
                    : 'Organization'}
                </th>
                <th>ID</th>
                <th>
                  {props.response && 'users' in props.response
                    ? 'Verification'
                    : 'Last change'}
                </th>
              </tr>
            </thead>
            <tbody>
              {props.rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    {props.onInspect ? (
                      <button
                        className="inspectRecord"
                        disabled={props.submitting}
                        onClick={() => props.onInspect?.(row.id)}
                      >
                        {row.primary}
                      </button>
                    ) : (
                      row.primary
                    )}
                  </td>
                  <td>{row.id}</td>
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
    </div>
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

function syncSearchControls(
  current: SearchControls,
  response: InternalSearchResponse
): SearchControls {
  return {
    ...current,
    page: response.pagination.page,
    pageSize: response.pagination.page_size as PageSize,
    sortBy: response.sorting.sort_by,
    sortDirection: response.sorting.sort_direction,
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
    sortDirection: response.sorting.sort_direction,
  };
}

function syncUserControls(
  current: UserControls,
  response: InternalUsersResponse
): UserControls {
  return {
    ...current,
    page: response.pagination.page,
    pageSize: response.pagination.page_size as PageSize,
    sortBy: response.sorting.sort_by,
    sortDirection: response.sorting.sort_direction,
  };
}

function formatLabel(value: string) {
  return value.replace(/_/g, ' ');
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
