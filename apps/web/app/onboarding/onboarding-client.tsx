'use client';

import Link from 'next/link';
import { ArrowRight, Building2, CheckCircle2, Plus } from 'lucide-react';
import { WorkspaceContext } from '../../components/AppShell';
import '../../components/directory.css';
import { useContext, useEffect, useState, type FormEvent } from 'react';
import type {
  CurrentOrganizationResponse,
  CreateOrganizationResponse,
  ListOrganizationsResponse,
  SelectActiveOrganizationResponse,
} from '@meridian/contracts';
import { apiFetch, getErrorMessage } from '../../lib/api';

type SessionResponse = {
  user: {
    email: string;
  };
};

export function OnboardingClient() {
  const { setOrganization } = useContext(WorkspaceContext);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [currentOrganization, setCurrentOrganization] =
    useState<CurrentOrganizationResponse | null>(null);
  const [organizations, setOrganizations] = useState<
    ListOrganizationsResponse['organizations']
  >([]);
  const [organizationName, setOrganizationName] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadOnboardingState();
  }, []);

  async function loadOnboardingState() {
    setLoading(true);
    setError(null);

    try {
      const sessionResponse = await apiFetch<SessionResponse>('/auth/session');
      const currentResponse = await apiFetch<CurrentOrganizationResponse>(
        '/organizations/current'
      );
      const organizationsResponse =
        await apiFetch<ListOrganizationsResponse>('/organizations');

      setSessionEmail(sessionResponse.user.email);
      setCurrentOrganization(currentResponse);
      setOrganization?.(currentResponse);
      setOrganizations(organizationsResponse.organizations);
    } catch (requestError) {
      setSessionEmail(null);
      setCurrentOrganization(null);
      setOrganizations([]);
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await apiFetch<CreateOrganizationResponse>('/organizations', {
        method: 'POST',
        body: JSON.stringify({
          name: organizationName,
        }),
      });

      setOrganizationName('');
      await loadOnboardingState();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSelectOrganization(organizationId: string) {
    setSubmitting(true);
    setError(null);

    try {
      await apiFetch<SelectActiveOrganizationResponse>(
        '/organizations/select-active',
        {
          method: 'POST',
          body: JSON.stringify({
            organization_id: organizationId,
          }),
        }
      );

      await loadOnboardingState();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="directory">
      <header className="dir-head">
        <div>
          <h2>Your organizations</h2>
          <p>Choose where to work or create a new agency.</p>
        </div>
      </header>
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      <div className="org-banner">
        <svg viewBox="0 0 300 140" aria-hidden="true">
          {Array.from({ length: 30 }, (_, i) => (
            <path
              key={i}
              d={`M0 ${132 + i * 4} Q90 ${-90 + i * 8} 165 ${59 + i * 4} T320 ${-65 + i * 8}`}
            />
          ))}
        </svg>
        <div>
          <span>Current workspace</span>
          <h3>
            {loading
              ? 'Loading…'
              : (currentOrganization?.organization?.name ??
                'No organization selected')}
          </h3>
          <p>
            {sessionEmail}
            {currentOrganization?.membership &&
              ' · ' + currentOrganization.membership.role}
          </p>
        </div>
        {!loading && currentOrganization?.organization && (
          <Link className="button" href="/dashboard">
            Open dashboard <ArrowRight size={16} />
          </Link>
        )}
      </div>
      <div className="org-columns">
        <article className="dir-card">
          <h3>
            Organizations <span>{organizations.length}</span>
          </h3>
          {loading ? (
            <p role="status">Loading organizations…</p>
          ) : organizations.length === 0 ? (
            <div className="dir-empty">
              <div className="dir-art">
                <Building2 />
              </div>
              <h3>No organizations yet</h3>
              <p>Create your first organization to get started.</p>
            </div>
          ) : (
            organizations.map((item) => (
              <div className="org-entry" key={item.organization.id}>
                <i>
                  <Building2 size={18} />
                </i>
                <div>
                  <strong>{item.organization.name}</strong>
                  <p>{item.membership.role}</p>
                </div>
                <button
                  className={item.current ? 'button org-selected' : 'button'}
                  disabled={submitting || item.current}
                  onClick={() =>
                    void handleSelectOrganization(item.organization.id)
                  }
                >
                  {item.current ? (
                    <>
                      <CheckCircle2 size={15} />
                      Selected
                    </>
                  ) : (
                    'Select'
                  )}
                </button>
              </div>
            ))
          )}
        </article>
        <article className="dir-card">
          <h3>New organization</h3>
          <form
            className="form-stack"
            onSubmit={(event) => void handleCreateOrganization(event)}
          >
            <label className="form-field">
              <span>Organization name</span>
              <input
                className="text-input"
                name="name"
                value={organizationName}
                onChange={(event) => setOrganizationName(event.target.value)}
                placeholder="Meridian Agency"
                disabled={submitting}
              />
            </label>
            <div className="form-actions">
              <button
                className="button button--primary"
                type="submit"
                disabled={submitting || !organizationName.trim()}
              >
                <Plus size={16} />
                {submitting ? 'Saving...' : 'Create organization'}
              </button>
            </div>
          </form>
        </article>
      </div>
    </section>
  );
}
