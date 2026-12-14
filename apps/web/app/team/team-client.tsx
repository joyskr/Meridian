'use client';

import { Directory, type Editor } from '../../components/Directory';
import { useEffect, useState, type ChangeEvent } from 'react';
import type {
  CurrentOrganizationResponse,
  ListMembershipsResponse,
  MembershipDetailResponse,
  MembershipRole,
  UpdateMembershipRoleResponse,
} from '@meridian/contracts';
import { apiFetch, getErrorMessage } from '../../lib/api';

const ROLE_OPTIONS: MembershipRole[] = [
  'owner',
  'admin',
  'manager',
  'analyst',
  'viewer',
];

export function TeamClient() {
  const [editor, setEditor] = useState<Editor>(null);
  const [currentOrganization, setCurrentOrganization] =
    useState<CurrentOrganizationResponse | null>(null);
  const [memberships, setMemberships] = useState<
    ListMembershipsResponse['memberships']
  >([]);
  const [selectedMembership, setSelectedMembership] =
    useState<MembershipDetailResponse | null>(null);
  const [selectedRole, setSelectedRole] = useState<MembershipRole>('viewer');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadTeamState();
  }, []);

  async function loadTeamState(selectedMembershipId?: string) {
    setLoading(true);
    setError(null);

    try {
      const currentResponse = await apiFetch<CurrentOrganizationResponse>(
        '/organizations/current'
      );
      setCurrentOrganization(currentResponse);

      if (!currentResponse.organization) {
        setMemberships([]);
        setSelectedMembership(null);
        return;
      }

      const currentRole = currentResponse.membership?.role ?? null;

      if (currentRole !== 'owner' && currentRole !== 'admin') {
        setMemberships([]);
        setSelectedMembership(null);
        return;
      }

      const membershipsResponse =
        await apiFetch<ListMembershipsResponse>('/memberships');
      setMemberships(membershipsResponse.memberships);

      const nextSelectedMembershipId =
        selectedMembershipId ??
        selectedMembership?.membership.id ??
        membershipsResponse.memberships[0]?.membership.id;

      if (nextSelectedMembershipId) {
        const membershipResponse = await apiFetch<MembershipDetailResponse>(
          `/memberships/${nextSelectedMembershipId}`
        );
        setSelectedMembership(membershipResponse);
        setSelectedRole(membershipResponse.membership.role);
      } else {
        setSelectedMembership(null);
      }
    } catch (requestError) {
      setCurrentOrganization(null);
      setMemberships([]);
      setSelectedMembership(null);
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectMembership(membershipId: string) {
    setSubmitting(true);
    setError(null);

    try {
      const membershipResponse = await apiFetch<MembershipDetailResponse>(
        `/memberships/${membershipId}`
      );
      setSelectedMembership(membershipResponse);
      setSelectedRole(membershipResponse.membership.role);
      setEditor('detail');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleUpdate() {
    if (!selectedMembership) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const updatedMembership = await apiFetch<UpdateMembershipRoleResponse>(
        `/memberships/${selectedMembership.membership.id}/role`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            role: selectedRole,
          }),
        }
      );

      setSelectedMembership(updatedMembership);
      await loadTeamState(updatedMembership.membership.id);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeactivateMembership() {
    if (!selectedMembership) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await apiFetch(
        `/memberships/${selectedMembership.membership.id}/deactivate`,
        {
          method: 'PATCH',
        }
      );

      await loadTeamState();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  const currentRole = currentOrganization?.membership?.role ?? null;
  const canManageTeam = currentRole === 'owner' || currentRole === 'admin';

  return (
    <Directory
      section="Members"
      entries={memberships.map((r) => ({
        id: r.membership.id,
        name: r.user.email,
        info: r.membership.role,
        extra: r.current ? 'You' : 'Member',
        status: r.membership.status,
      }))}
      loading={loading}
      busy={submitting}
      error={error}
      hasOrganization={Boolean(currentOrganization?.organization)}
      onSelect={handleSelectMembership}
      editor={editor}
      onEditor={(mode) => {
        setError(null);
        setEditor(mode);
      }}
      restricted={!canManageTeam}
      detail={
        <article className="dir-fields">
          {loading ? <p>Loading member...</p> : null}
          {!loading && !selectedMembership ? (
            <p className="panel__muted">
              Select a membership to inspect or change it.
            </p>
          ) : null}
          {!loading && selectedMembership ? (
            <div className="form-stack">
              <div className="detail-list">
                <p>
                  <strong>Email:</strong> {selectedMembership.user.email}
                </p>
                <p>
                  <strong>Role:</strong> {selectedMembership.membership.role}
                </p>
                <p>
                  <strong>Status:</strong>{' '}
                  {selectedMembership.membership.status}
                </p>
              </div>

              {canManageTeam ? (
                <>
                  <label className="form-field">
                    <span>New role</span>
                    <select
                      className="text-input"
                      value={selectedRole}
                      onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                        setSelectedRole(event.target.value as MembershipRole)
                      }
                      disabled={submitting}
                    >
                      {ROLE_OPTIONS.map((roleOption) => (
                        <option key={roleOption} value={roleOption}>
                          {roleOption}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="form-actions">
                    <button
                      className="button button--primary"
                      type="button"
                      disabled={
                        submitting ||
                        selectedRole === selectedMembership.membership.role
                      }
                      onClick={() => void handleRoleUpdate()}
                    >
                      {submitting ? 'Saving...' : 'Update role'}
                    </button>
                    <button
                      className="button button--danger"
                      type="button"
                      disabled={
                        submitting ||
                        selectedMembership.membership.status === 'deactivated'
                      }
                      onClick={() => void handleDeactivateMembership()}
                    >
                      {submitting ? 'Saving...' : 'Deactivate membership'}
                    </button>
                  </div>
                </>
              ) : (
                <p className="panel__muted">
                  Only owners and admins can change team access.
                </p>
              )}
            </div>
          ) : null}
        </article>
      }
    />
  );
}
