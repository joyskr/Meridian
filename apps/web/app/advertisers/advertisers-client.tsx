'use client';

import { PartnerIntegration } from '../../components/PartnerIntegration';
import {
  ProfileFields,
  RecordSummary,
  type Profile,
} from '../../components/Profiles';
import { Directory, type Editor } from '../../components/Directory';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  Advertiser,
  AdvertiserDetailResponse,
  CreateAdvertiserRequest,
  CurrentOrganizationResponse,
  ListAdvertisersResponse,
  UpdateAdvertiserRequest,
} from '@meridian/contracts';
import { apiFetch, getErrorMessage } from '../../lib/api';

type AdvertiserFormState = {
  profile: Profile;
  name: string;
  website_url: string;
  primary_contact_name: string;
  primary_contact_email: string;
  billing_contact: string;
  billing_email: string;
  monthly_budget: string;
  notes: string;
};

const EMPTY_FORM: AdvertiserFormState = {
  profile: {},
  name: '',
  website_url: '',
  primary_contact_name: '',
  primary_contact_email: '',
  billing_contact: '',
  billing_email: '',
  monthly_budget: '',
  notes: '',
};

const STATUS_OPTIONS: Array<'active' | 'archived' | 'all'> = [
  'active',
  'archived',
  'all',
];

export function AdvertisersClient() {
  const [issued, setIssued] = useState<{ id: string; key: string }>();
  const [editor, setEditor] = useState<Editor>(null);
  const [currentOrganization, setCurrentOrganization] =
    useState<CurrentOrganizationResponse | null>(null);
  const [advertisers, setAdvertisers] = useState<
    ListAdvertisersResponse['advertisers']
  >([]);
  const [selectedAdvertiser, setSelectedAdvertiser] =
    useState<AdvertiserDetailResponse | null>(null);
  const [createForm, setCreateForm] = useState<AdvertiserFormState>(EMPTY_FORM);
  const [editForm, setEditForm] = useState<AdvertiserFormState>(EMPTY_FORM);
  const [statusFilter, setStatusFilter] = useState<
    'active' | 'archived' | 'all'
  >('active');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadAdvertiserState();
  }, []);

  async function loadAdvertiserState(
    nextStatusFilter: 'active' | 'archived' | 'all' = statusFilter,
    selectedAdvertiserId?: string
  ) {
    setLoading(true);
    setError(null);

    try {
      const currentResponse = await apiFetch<CurrentOrganizationResponse>(
        '/organizations/current'
      );
      setCurrentOrganization(currentResponse);
      setStatusFilter(nextStatusFilter);

      if (!currentResponse.organization) {
        setAdvertisers([]);
        setSelectedAdvertiser(null);
        return;
      }

      const advertisersResponse = await apiFetch<ListAdvertisersResponse>(
        `/advertisers?status=${encodeURIComponent(nextStatusFilter)}`
      );
      setAdvertisers(advertisersResponse.advertisers);

      const nextSelectedAdvertiserId =
        selectedAdvertiserId ??
        selectedAdvertiser?.advertiser.id ??
        advertisersResponse.advertisers[0]?.id;

      if (nextSelectedAdvertiserId) {
        const detailResponse = await apiFetch<AdvertiserDetailResponse>(
          `/advertisers/${nextSelectedAdvertiserId}`
        );
        setSelectedAdvertiser(detailResponse);
        setEditForm(toFormState(detailResponse.advertiser));
      } else {
        setSelectedAdvertiser(null);
        setEditForm(EMPTY_FORM);
      }
    } catch (requestError) {
      setCurrentOrganization(null);
      setAdvertisers([]);
      setSelectedAdvertiser(null);
      setEditForm(EMPTY_FORM);
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectAdvertiser(advertiserId: string) {
    setSubmitting(true);
    setError(null);

    try {
      const detailResponse = await apiFetch<AdvertiserDetailResponse>(
        `/advertisers/${advertiserId}`
      );
      setSelectedAdvertiser(detailResponse);
      setEditForm(toFormState(detailResponse.advertiser));
      setEditor('detail');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateAdvertiser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await apiFetch<
        AdvertiserDetailResponse & { postback_key?: string }
      >('/advertisers?include_postback_key=true', {
        method: 'POST',
        body: JSON.stringify(toRequestPayload(createForm)),
      });

      setCreateForm(EMPTY_FORM);
      await loadAdvertiserState(statusFilter, response.advertiser.id);
      if (response.postback_key)
        setIssued({ id: response.advertiser.id, key: response.postback_key });
      setEditor(response.postback_key ? 'detail' : null);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateAdvertiser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedAdvertiser) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await apiFetch<AdvertiserDetailResponse>(
        `/advertisers/${selectedAdvertiser.advertiser.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(toRequestPayload(editForm)),
        }
      );

      setSelectedAdvertiser(response);
      setEditForm(toFormState(response.advertiser));
      await loadAdvertiserState(statusFilter, response.advertiser.id);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleArchiveToggle() {
    if (!selectedAdvertiser) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const path =
        selectedAdvertiser.advertiser.status === 'archived'
          ? `/advertisers/${selectedAdvertiser.advertiser.id}/restore`
          : `/advertisers/${selectedAdvertiser.advertiser.id}/archive`;

      const response = await apiFetch<AdvertiserDetailResponse>(path, {
        method: 'POST',
      });

      setSelectedAdvertiser(response);
      setEditForm(toFormState(response.advertiser));
      await loadAdvertiserState(statusFilter, response.advertiser.id);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  const currentRole = currentOrganization?.membership?.role ?? null;
  const admin = currentRole === 'owner' || currentRole === 'admin';
  const canManageAdvertisers =
    currentRole === 'owner' ||
    currentRole === 'admin' ||
    currentRole === 'manager';

  return (
    <Directory
      section="Advertisers"
      tools={{
        kind: 'Advertisers',
        admin,
        organizationId: currentOrganization?.organization?.id ?? '',
        refresh: () => loadAdvertiserState('all'),
      }}
      entries={advertisers.map((r) => ({
        id: r.id,
        name: r.name,
        data: { ...r, ...r.profile },
        keywords: [r.billing_contact, r.billing_email, r.website_url],
        info: r.primary_contact_name || '—',
        extra: r.primary_contact_email || '—',
        status: r.status,
      }))}
      loading={loading}
      busy={submitting}
      error={error}
      hasOrganization={Boolean(currentOrganization?.organization)}
      onSelect={handleSelectAdvertiser}
      editor={editor}
      onEditor={(mode) => {
        setError(null);
        setIssued(undefined);
        setEditor(mode);
      }}
      filter={
        <label className="form-field">
          <span>Status</span>
          <select
            className="text-input"
            value={statusFilter}
            disabled={loading || submitting}
            onChange={(event: ChangeEvent<HTMLSelectElement>) =>
              void loadAdvertiserState(
                event.target.value as 'active' | 'archived' | 'all'
              )
            }
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option === 'all' ? 'All statuses' : option}
              </option>
            ))}
          </select>
        </label>
      }
      create={
        canManageAdvertisers && (
          <article className="dir-fields">
            {!canManageAdvertisers ? (
              <p className="panel__muted">
                Advertiser creation is available only to manager, admin, or
                owner roles.
              </p>
            ) : (
              <form
                className="form-stack"
                onSubmit={(event) => void handleCreateAdvertiser(event)}
              >
                <AdvertiserFormFields
                  admin={admin}
                  form={createForm}
                  disabled={submitting}
                  onChange={setCreateForm}
                />
                <div className="form-actions">
                  <button
                    className="button button--primary"
                    type="submit"
                    disabled={submitting}
                  >
                    {submitting ? 'Saving...' : 'Create advertiser'}
                  </button>
                </div>
              </form>
            )}
          </article>
        )
      }
      detail={
        <article className="dir-fields">
          {loading ? <p>Loading advertiser...</p> : null}
          {!loading && !selectedAdvertiser ? (
            <p className="panel__muted">
              Select an advertiser to inspect or edit it.
            </p>
          ) : null}
          {!loading && selectedAdvertiser ? (
            <div className="form-stack">
              <div className="detail-list">
                <p>
                  <strong>Name:</strong> {selectedAdvertiser.advertiser.name}
                </p>
                {currentRole && currentRole !== 'viewer' && (
                  <PartnerIntegration
                    kind="advertisers"
                    key={selectedAdvertiser.advertiser.id}
                    id={selectedAdvertiser.advertiser.id}
                    role={currentRole}
                    initialKey={
                      issued?.id === selectedAdvertiser.advertiser.id
                        ? issued.key
                        : undefined
                    }
                  />
                )}
                <RecordSummary
                  kind="Advertisers"
                  id={selectedAdvertiser.advertiser.id}
                  profile={selectedAdvertiser.advertiser.profile ?? {}}
                />
                {selectedAdvertiser.advertiser.billing_contact && (
                  <p>
                    <strong>Billing contact: </strong>
                    {selectedAdvertiser.advertiser.billing_contact}
                  </p>
                )}
                {selectedAdvertiser.advertiser.billing_email && (
                  <p>
                    <strong>Billing email: </strong>
                    {selectedAdvertiser.advertiser.billing_email}
                  </p>
                )}
                {selectedAdvertiser.advertiser.monthly_budget && (
                  <p>
                    <strong>Monthly budget (USD): </strong>
                    {selectedAdvertiser.advertiser.monthly_budget}
                  </p>
                )}
                <p>
                  <strong>Status:</strong>{' '}
                  {selectedAdvertiser.advertiser.status}
                </p>
                <p>
                  <strong>Website:</strong>{' '}
                  {selectedAdvertiser.advertiser.website_url ?? 'Not set'}
                </p>
              </div>

              {canManageAdvertisers ? (
                <form
                  className="form-stack"
                  onSubmit={(event) => void handleUpdateAdvertiser(event)}
                >
                  <AdvertiserFormFields
                    admin={admin}
                    form={editForm}
                    disabled={submitting}
                    onChange={setEditForm}
                  />
                  <div className="form-actions">
                    <button
                      className="button button--primary"
                      type="submit"
                      disabled={submitting}
                    >
                      {submitting ? 'Saving...' : 'Update advertiser'}
                    </button>
                    <button
                      className={
                        selectedAdvertiser.advertiser.status === 'archived'
                          ? 'button button--primary'
                          : 'button button--danger'
                      }
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleArchiveToggle()}
                    >
                      {submitting
                        ? 'Saving...'
                        : selectedAdvertiser.advertiser.status === 'archived'
                          ? 'Restore advertiser'
                          : 'Archive advertiser'}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="panel__muted">
                  This role can view advertisers but cannot create, update,
                  archive, or restore them.
                </p>
              )}
            </div>
          ) : null}
        </article>
      }
    />
  );
}

function AdvertiserFormFields({
  admin,
  form,
  disabled,
  onChange,
}: {
  admin: boolean;
  form: AdvertiserFormState;
  disabled: boolean;
  onChange: (next: AdvertiserFormState) => void;
}) {
  function updateField<Key extends keyof AdvertiserFormState>(
    key: Key,
    value: AdvertiserFormState[Key]
  ) {
    onChange({
      ...form,
      [key]: value,
    });
  }

  return (
    <>
      <label className="form-field">
        <span>Name</span>
        <input
          className="text-input"
          value={form.name}
          disabled={disabled}
          onChange={(event) => updateField('name', event.target.value)}
          required
        />
      </label>
      <label className="form-field">
        <span>Website URL</span>
        <input
          className="text-input"
          value={form.website_url}
          disabled={disabled}
          onChange={(event) => updateField('website_url', event.target.value)}
          placeholder="https://advertiser.example"
        />
      </label>
      <label className="form-field">
        <span>Primary contact name</span>
        <input
          className="text-input"
          value={form.primary_contact_name}
          disabled={disabled}
          onChange={(event) =>
            updateField('primary_contact_name', event.target.value)
          }
        />
      </label>
      <label className="form-field">
        <span>Primary contact email</span>
        <input
          className="text-input"
          value={form.primary_contact_email}
          disabled={disabled}
          onChange={(event) =>
            updateField('primary_contact_email', event.target.value)
          }
          placeholder="advertiser@example.com"
        />
      </label>
      <fieldset className="campaignFields">
        <legend>Billing details</legend>
        <label className="form-field">
          <span>Billing contact</span>
          <input
            className="text-input"
            maxLength={160}
            value={form.billing_contact}
            disabled={disabled}
            placeholder="Accounts payable"
            onChange={(event) =>
              updateField('billing_contact', event.target.value)
            }
          />
        </label>
        <label className="form-field">
          <span>Billing email</span>
          <input
            className="text-input"
            type="email"
            maxLength={254}
            value={form.billing_email}
            disabled={disabled}
            placeholder="billing@example.com"
            onChange={(event) =>
              updateField('billing_email', event.target.value)
            }
          />
        </label>
        <label className="form-field">
          <span>Monthly budget (USD)</span>
          <input
            className="text-input"
            type="number"
            min="0"
            max="9999999999.99"
            step="0.01"
            value={form.monthly_budget}
            disabled={disabled}
            placeholder="5000.00"
            onChange={(event) =>
              updateField('monthly_budget', event.target.value)
            }
          />
        </label>
        <small>
          For planning only. This budget does not stop traffic or trigger
          alerts.
        </small>
      </fieldset>
      <label className="form-field">
        <span>Notes</span>
        <textarea
          className="text-input text-area"
          value={form.notes}
          disabled={disabled}
          onChange={(event) => updateField('notes', event.target.value)}
          rows={4}
        />
      </label>
      <ProfileFields
        kind="Advertisers"
        admin={admin}
        profile={form.profile}
        disabled={disabled}
        onChange={(v) => updateField('profile', v)}
      />
    </>
  );
}

function toRequestPayload(
  form: AdvertiserFormState
): CreateAdvertiserRequest | UpdateAdvertiserRequest {
  return {
    profile: form.profile,
    name: form.name,
    website_url: emptyToNull(form.website_url),
    primary_contact_name: emptyToNull(form.primary_contact_name),
    primary_contact_email: emptyToNull(form.primary_contact_email),
    billing_contact: emptyToNull(form.billing_contact),
    billing_email: emptyToNull(form.billing_email),
    monthly_budget: emptyToNull(form.monthly_budget),
    notes: emptyToNull(form.notes),
  };
}

function toFormState(advertiser: Advertiser): AdvertiserFormState {
  return {
    profile: advertiser.profile ?? {},
    name: advertiser.name,
    website_url: advertiser.website_url ?? '',
    primary_contact_name: advertiser.primary_contact_name ?? '',
    primary_contact_email: advertiser.primary_contact_email ?? '',
    billing_contact: advertiser.billing_contact ?? '',
    billing_email: advertiser.billing_email ?? '',
    monthly_budget: advertiser.monthly_budget ?? '',
    notes: advertiser.notes ?? '',
  };
}

function emptyToNull(value: string) {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}
