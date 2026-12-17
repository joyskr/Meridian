'use client';

import { PortalAccess, type Delivery } from './PortalAccess';
import { PartnerIntegration } from '../../components/PartnerIntegration';
import {
  ProfileFields,
  RecordSummary,
  type Profile,
} from '../../components/Profiles';
import { Directory, type Editor } from '../../components/Directory';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  CurrentOrganizationResponse,
  CreatePublisherRequest,
  ListPublishersResponse,
  Publisher,
  PublisherDetailResponse,
  PublisherTierSettingsResponse,
  UpdatePublisherRequest,
} from '@meridian/contracts';
import { apiFetch, getErrorMessage } from '../../lib/api';

type PublisherFormState = {
  profile: Profile;
  name: string;
  website_url: string;
  primary_contact_name: string;
  primary_contact_email: string;
  country: string;
  timezone: string;
  notes: string;
  publisher_tier: 'tier_1' | 'tier_2' | 'tier_3' | 'tier_4';
  publisher_postback_percent: string;
};

type TierSettingsFormState = {
  tier_1: string;
  tier_2: string;
  tier_3: string;
  tier_4: string;
};

const EMPTY_FORM: PublisherFormState = {
  profile: {},
  name: '',
  website_url: '',
  primary_contact_name: '',
  primary_contact_email: '',
  country: '',
  timezone: '',
  notes: '',
  publisher_tier: 'tier_1',
  publisher_postback_percent: '100',
};

const EMPTY_TIER_SETTINGS: TierSettingsFormState = {
  tier_1: '40',
  tier_2: '55',
  tier_3: '70',
  tier_4: '80',
};

const STATUS_OPTIONS: Array<'active' | 'archived' | 'all'> = [
  'active',
  'archived',
  'all',
];

export function PublishersClient() {
  const [inviteEmail, setInviteEmail] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ id: string; delivery: Delivery }>();
  const [editor, setEditor] = useState<Editor>(null);
  const [currentOrganization, setCurrentOrganization] =
    useState<CurrentOrganizationResponse | null>(null);
  const [publishers, setPublishers] = useState<
    ListPublishersResponse['publishers']
  >([]);
  const [selectedPublisher, setSelectedPublisher] =
    useState<PublisherDetailResponse | null>(null);
  const [tierSettings, setTierSettings] =
    useState<TierSettingsFormState>(EMPTY_TIER_SETTINGS);
  const [createForm, setCreateForm] = useState<PublisherFormState>(EMPTY_FORM);
  const [editForm, setEditForm] = useState<PublisherFormState>(EMPTY_FORM);
  const [statusFilter, setStatusFilter] = useState<
    'active' | 'archived' | 'all'
  >('active');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadPublisherState();
  }, []);

  async function loadPublisherState(
    nextStatusFilter: 'active' | 'archived' | 'all' = statusFilter,
    selectedPublisherId?: string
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
        setPublishers([]);
        setTierSettings(EMPTY_TIER_SETTINGS);
        setSelectedPublisher(null);
        return;
      }

      const membershipRole = currentResponse.membership?.role ?? null;
      const [publishersResponse, tierSettingsResponse] = await Promise.all([
        apiFetch<ListPublishersResponse>(
          `/publishers?status=${encodeURIComponent(nextStatusFilter)}`
        ),
        membershipRole === 'owner' || membershipRole === 'admin'
          ? apiFetch<PublisherTierSettingsResponse>('/publisher-tier-settings')
          : Promise.resolve(null),
      ]);
      setPublishers(publishersResponse.publishers);
      if (tierSettingsResponse) {
        setTierSettings({
          tier_1: tierSettingsResponse.tier_settings.tier_1.toString(),
          tier_2: tierSettingsResponse.tier_settings.tier_2.toString(),
          tier_3: tierSettingsResponse.tier_settings.tier_3.toString(),
          tier_4: tierSettingsResponse.tier_settings.tier_4.toString(),
        });
      }

      const nextSelectedPublisherId =
        selectedPublisherId ??
        selectedPublisher?.publisher.id ??
        publishersResponse.publishers[0]?.id;

      if (nextSelectedPublisherId) {
        const detailResponse = await apiFetch<PublisherDetailResponse>(
          `/publishers/${nextSelectedPublisherId}`
        );
        setSelectedPublisher(detailResponse);
        setEditForm(toFormState(detailResponse.publisher));
      } else {
        setSelectedPublisher(null);
        setEditForm(EMPTY_FORM);
      }
    } catch (requestError) {
      setCurrentOrganization(null);
      setPublishers([]);
      setTierSettings(EMPTY_TIER_SETTINGS);
      setSelectedPublisher(null);
      setEditForm(EMPTY_FORM);
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectPublisher(publisherId: string) {
    setSubmitting(true);
    setError(null);

    try {
      const detailResponse = await apiFetch<PublisherDetailResponse>(
        `/publishers/${publisherId}`
      );
      setSelectedPublisher(detailResponse);
      setEditForm(toFormState(detailResponse.publisher));
      setEditor('detail');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreatePublisher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await apiFetch<PublisherDetailResponse>('/publishers', {
        method: 'POST',
        body: JSON.stringify(
          toRequestPayload(createForm, canManagePublisherControls)
        ),
      });

      setCreateForm(EMPTY_FORM);
      await loadPublisherState(statusFilter, response.publisher.id);
      if (admin && inviteEmail !== null) {
        const id = response.publisher.id;
        setInviteEmail(null);
        setEditor('detail');
        try {
          const delivery = await apiFetch<Delivery>(
            '/publishers/' + id + '/portal',
            {
              method: 'POST',
              body: JSON.stringify({ action: 'invite', email: inviteEmail }),
            }
          );
          setIssued({ id, delivery });
        } catch (e) {
          setError(
            'Publisher created. Invitation failed. ' + getErrorMessage(e)
          );
        }
      } else setEditor(null);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdatePublisher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedPublisher) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await apiFetch<PublisherDetailResponse>(
        `/publishers/${selectedPublisher.publisher.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(
            toRequestPayload(editForm, canManagePublisherControls)
          ),
        }
      );

      setSelectedPublisher(response);
      setEditForm(toFormState(response.publisher));
      await loadPublisherState(statusFilter, response.publisher.id);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleArchiveToggle() {
    if (!selectedPublisher) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const path =
        selectedPublisher.publisher.status === 'archived'
          ? `/publishers/${selectedPublisher.publisher.id}/restore`
          : `/publishers/${selectedPublisher.publisher.id}/archive`;

      const response = await apiFetch<PublisherDetailResponse>(path, {
        method: 'POST',
      });

      setSelectedPublisher(response);
      setEditForm(toFormState(response.publisher));
      await loadPublisherState(statusFilter, response.publisher.id);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateTierSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await apiFetch<PublisherTierSettingsResponse>(
        '/publisher-tier-settings',
        {
          method: 'PATCH',
          body: JSON.stringify({
            tier_1: Number(tierSettings.tier_1),
            tier_2: Number(tierSettings.tier_2),
            tier_3: Number(tierSettings.tier_3),
            tier_4: Number(tierSettings.tier_4),
          }),
        }
      );

      setTierSettings({
        tier_1: response.tier_settings.tier_1.toString(),
        tier_2: response.tier_settings.tier_2.toString(),
        tier_3: response.tier_settings.tier_3.toString(),
        tier_4: response.tier_settings.tier_4.toString(),
      });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  const currentRole = currentOrganization?.membership?.role ?? null;
  const admin = currentRole === 'owner' || currentRole === 'admin';
  const canManagePublishers =
    currentRole === 'owner' ||
    currentRole === 'admin' ||
    currentRole === 'manager';
  const canManagePublisherControls =
    currentRole === 'owner' || currentRole === 'admin';

  return (
    <Directory
      section="Publishers"
      tools={{
        kind: 'Publishers',
        admin,
        organizationId: currentOrganization?.organization?.id ?? '',
        refresh: () => loadPublisherState('all'),
      }}
      entries={publishers.map((r) => ({
        id: r.id,
        name: r.name,
        data: { ...r, ...r.profile },
        keywords: [r.country, r.timezone, r.website_url],
        info: r.primary_contact_email || '—',
        extra: r.publisher_tier.replace('tier_', 'Tier '),
        status: r.status,
      }))}
      loading={loading}
      busy={submitting}
      error={error}
      hasOrganization={Boolean(currentOrganization?.organization)}
      onSelect={handleSelectPublisher}
      editor={editor}
      onEditor={(mode) => {
        setError(null);
        setInviteEmail(null);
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
              void loadPublisherState(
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
        canManagePublishers && (
          <article className="dir-fields">
            {!canManagePublishers ? (
              <p className="panel__muted">
                Publisher creation is available only to manager, admin, or owner
                roles.
              </p>
            ) : (
              <form
                className="form-stack"
                onSubmit={(event) => void handleCreatePublisher(event)}
              >
                <PublisherFormFields
                  admin={admin}
                  form={createForm}
                  disabled={submitting}
                  canManagePublisherControls={canManagePublisherControls}
                  onChange={setCreateForm}
                />
                {admin && (
                  <>
                    <label>
                      <input
                        type="checkbox"
                        checked={inviteEmail !== null}
                        onChange={(e) =>
                          setInviteEmail(
                            e.target.checked
                              ? createForm.primary_contact_email
                              : null
                          )
                        }
                      />{' '}
                      Invite to publisher portal
                    </label>
                    {inviteEmail !== null && (
                      <label className="form-field">
                        Portal login email
                        <input
                          className="text-input"
                          type="email"
                          required
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                        />
                        <small>
                          Invites start with approved conversion and payout
                          access. For restricted access, create the publisher
                          first and set permissions before inviting.
                        </small>
                      </label>
                    )}
                  </>
                )}
                <div className="form-actions">
                  <button
                    className="button button--primary"
                    type="submit"
                    disabled={submitting}
                  >
                    {submitting ? 'Saving...' : 'Create publisher'}
                  </button>
                </div>
              </form>
            )}
          </article>
        )
      }
      tiers={
        canManagePublisherControls && (
          <article className="dir-fields">
            <form
              className="form-stack"
              onSubmit={(event) => void handleUpdateTierSettings(event)}
            >
              <div className="panel-grid">
                {(['tier_1', 'tier_2', 'tier_3', 'tier_4'] as const).map(
                  (tierKey) => (
                    <label className="form-field" key={tierKey}>
                      <span>{tierKey.replace('tier_', 'Tier ')} (%)</span>
                      <input
                        className="text-input"
                        type="number"
                        min="0"
                        max="100"
                        value={tierSettings[tierKey]}
                        disabled={submitting}
                        onChange={(event) =>
                          setTierSettings((previous) => ({
                            ...previous,
                            [tierKey]: event.target.value,
                          }))
                        }
                      />
                    </label>
                  )
                )}
              </div>
              <div className="form-actions">
                <button
                  className="button button--primary"
                  type="submit"
                  disabled={submitting}
                >
                  {submitting ? 'Saving...' : 'Update tier settings'}
                </button>
              </div>
            </form>
          </article>
        )
      }
      detail={
        <article className="dir-fields">
          {loading ? <p>Loading publisher...</p> : null}
          {!loading && !selectedPublisher ? (
            <p className="panel__muted">
              Select a publisher to inspect or edit it.
            </p>
          ) : null}
          {!loading && selectedPublisher ? (
            <div className="form-stack">
              <div className="detail-list">
                <p>
                  <strong>Name:</strong> {selectedPublisher.publisher.name}
                </p>
                {admin && selectedPublisher.publisher.status === 'active' && (
                  <PortalAccess
                    key={selectedPublisher.publisher.id + (issued?.id ?? '')}
                    id={selectedPublisher.publisher.id}
                    contact={
                      selectedPublisher.publisher.primary_contact_email ?? ''
                    }
                    initial={
                      issued?.id === selectedPublisher.publisher.id
                        ? issued.delivery
                        : undefined
                    }
                  />
                )}
                {currentRole && currentRole !== 'viewer' && (
                  <PartnerIntegration
                    kind="publishers"
                    key={selectedPublisher.publisher.id}
                    id={selectedPublisher.publisher.id}
                    role={currentRole}
                  />
                )}
                <RecordSummary
                  kind="Publishers"
                  id={selectedPublisher.publisher.id}
                  profile={selectedPublisher.publisher.profile ?? {}}
                />
                {selectedPublisher.publisher.country && (
                  <p>
                    <strong>Country: </strong>
                    {selectedPublisher.publisher.country}
                  </p>
                )}
                {selectedPublisher.publisher.timezone && (
                  <p>
                    <strong>Time zone: </strong>
                    {selectedPublisher.publisher.timezone}
                  </p>
                )}
                <p>
                  <strong>Status:</strong> {selectedPublisher.publisher.status}
                </p>
                <p>
                  <strong>Website:</strong>{' '}
                  {selectedPublisher.publisher.website_url ?? 'Not set'}
                </p>
              </div>

              {canManagePublishers ? (
                <>
                  <form
                    className="form-stack"
                    onSubmit={(event) => void handleUpdatePublisher(event)}
                  >
                    <PublisherFormFields
                      admin={admin}
                      form={editForm}
                      disabled={submitting}
                      canManagePublisherControls={canManagePublisherControls}
                      onChange={setEditForm}
                    />
                    <div className="form-actions">
                      <button
                        className="button button--primary"
                        type="submit"
                        disabled={submitting}
                      >
                        {submitting ? 'Saving...' : 'Update publisher'}
                      </button>
                      <button
                        className={
                          selectedPublisher.publisher.status === 'archived'
                            ? 'button button--primary'
                            : 'button button--danger'
                        }
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleArchiveToggle()}
                      >
                        {submitting
                          ? 'Saving...'
                          : selectedPublisher.publisher.status === 'archived'
                            ? 'Restore publisher'
                            : 'Archive publisher'}
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <p className="panel__muted">
                  This role can view publishers but cannot create, update,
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

function PublisherFormFields({
  admin,
  form,
  disabled,
  canManagePublisherControls,
  onChange,
}: {
  admin: boolean;
  form: PublisherFormState;
  disabled: boolean;
  canManagePublisherControls: boolean;
  onChange: (next: PublisherFormState) => void;
}) {
  function updateField<Key extends keyof PublisherFormState>(
    key: Key,
    value: PublisherFormState[Key]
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
          placeholder="https://publisher.example"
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
          placeholder="publisher@example.com"
        />
      </label>
      <fieldset className="campaignFields">
        <legend>Location</legend>
        <label className="form-field">
          <span>Country</span>
          <input
            className="text-input"
            maxLength={160}
            autoComplete="country-name"
            list="country-options"
            value={form.country}
            disabled={disabled}
            placeholder="India"
            onChange={(event) => updateField('country', event.target.value)}
          />
        </label>
        <label className="form-field">
          <span>Time zone</span>
          <input
            className="text-input"
            list="publisher-zones"
            maxLength={80}
            value={form.timezone}
            disabled={disabled}
            placeholder="Asia/Kolkata"
            onChange={(event) => updateField('timezone', event.target.value)}
          />
        </label>
        <datalist id="publisher-zones">
          <option value="UTC" />
          {Intl.supportedValuesOf?.('timeZone').map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <small>Reports continue to use UTC.</small>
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
      {canManagePublisherControls ? (
        <div className="panel-grid">
          <label className="form-field">
            <span>Publisher tier</span>
            <select
              className="text-input"
              value={form.publisher_tier}
              disabled={disabled}
              onChange={(event) =>
                updateField(
                  'publisher_tier',
                  event.target.value as PublisherFormState['publisher_tier']
                )
              }
            >
              <option value="tier_1">tier_1</option>
              <option value="tier_2">tier_2</option>
              <option value="tier_3">tier_3</option>
              <option value="tier_4">tier_4</option>
            </select>
          </label>
          <label className="form-field">
            <span>Publisher postback percent</span>
            <input
              className="text-input"
              type="number"
              min="0"
              max="100"
              value={form.publisher_postback_percent}
              disabled={disabled}
              onChange={(event) =>
                updateField('publisher_postback_percent', event.target.value)
              }
            />
          </label>
        </div>
      ) : null}
      <ProfileFields
        kind="Publishers"
        admin={admin}
        profile={form.profile}
        disabled={disabled}
        onChange={(v) => updateField('profile', v)}
      />
    </>
  );
}

function toRequestPayload(
  form: PublisherFormState,
  includeControls: boolean
): CreatePublisherRequest | UpdatePublisherRequest {
  const payload: CreatePublisherRequest | UpdatePublisherRequest = {
    profile: form.profile,
    name: form.name,
    website_url: emptyToNull(form.website_url),
    primary_contact_name: emptyToNull(form.primary_contact_name),
    primary_contact_email: emptyToNull(form.primary_contact_email),
    country: emptyToNull(form.country),
    timezone: emptyToNull(form.timezone),
    notes: emptyToNull(form.notes),
  };

  if (includeControls) {
    payload.publisher_tier = form.publisher_tier;
    payload.publisher_postback_percent = emptyToNumber(
      form.publisher_postback_percent
    );
  }

  return payload;
}

function toFormState(publisher: Publisher): PublisherFormState {
  return {
    profile: publisher.profile ?? {},
    name: publisher.name,
    website_url: publisher.website_url ?? '',
    primary_contact_name: publisher.primary_contact_name ?? '',
    primary_contact_email: publisher.primary_contact_email ?? '',
    country: publisher.country ?? '',
    timezone: publisher.timezone ?? '',
    notes: publisher.notes ?? '',
    publisher_tier: publisher.publisher_tier,
    publisher_postback_percent: publisher.publisher_postback_percent.toString(),
  };
}

function emptyToNull(value: string) {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function emptyToNumber(value: string) {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : Number(trimmed);
}
