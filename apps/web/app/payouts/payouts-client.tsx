'use client';
import { PaymentConfirmation } from './PaymentConfirmation';
import { TrafficReview } from './TrafficReview';
import { Finance } from '../../components/Finance';
import { StatusBadge } from '../../components/StatusBadge';
import { Wallet } from 'lucide-react';

import {
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import type {
  CurrentOrganizationResponse,
  CreatePayoutAdjustmentRequest,
  CreatePayoutAdjustmentResponse,
  ListPayoutBatchesResponse,
  PayoutBatchDetailResponse,
  PayoutDetailResponse,
} from '@meridian/contracts';
import { apiFetch, getErrorMessage } from '../../lib/api';

type SessionResponse = {
  user: {
    email: string;
  };
};

type AdjustmentFormState = {
  adjustment_type: 'positive' | 'negative';
  adjustment_amount: string;
  reason: string;
};

const EMPTY_ADJUSTMENT_FORM: AdjustmentFormState = {
  adjustment_type: 'positive',
  adjustment_amount: '',
  reason: '',
};

const STATUS_OPTIONS: Array<
  'draft' | 'approved' | 'exported' | 'reconciled' | 'all'
> = ['all', 'draft', 'approved', 'exported', 'reconciled'];

export function PayoutsClient() {
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [currentOrganization, setCurrentOrganization] =
    useState<CurrentOrganizationResponse | null>(null);
  const [batches, setBatches] = useState<ListPayoutBatchesResponse['batches']>(
    []
  );
  const [selectedBatch, setSelectedBatch] =
    useState<PayoutBatchDetailResponse | null>(null);
  const [selectedPayout, setSelectedPayout] =
    useState<PayoutDetailResponse | null>(null);
  const [batchStatusFilter, setBatchStatusFilter] = useState<
    'draft' | 'approved' | 'exported' | 'reconciled' | 'all'
  >('all');
  const [adjustmentForm, setAdjustmentForm] = useState<AdjustmentFormState>(
    EMPTY_ADJUSTMENT_FORM
  );
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<{
    payout_count: number;
    publisher_payout_total: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadPayoutState();
  }, []);

  async function loadPayoutState(
    nextStatusFilter:
      | 'draft'
      | 'approved'
      | 'exported'
      | 'reconciled'
      | 'all' = batchStatusFilter,
    selectedBatchId?: string,
    selectedPayoutId?: string
  ) {
    setLoading(true);
    setError(null);

    try {
      const [sessionResponse, currentResponse] = await Promise.all([
        apiFetch<SessionResponse>('/auth/session'),
        apiFetch<CurrentOrganizationResponse>('/organizations/current'),
      ]);

      setSessionEmail(sessionResponse.user.email);
      setCurrentOrganization(currentResponse);
      setBatchStatusFilter(nextStatusFilter);

      if (!currentResponse.organization) {
        setBatches([]);
        setSelectedBatch(null);
        setSelectedPayout(null);
        return;
      }

      const batchesResponse = await apiFetch<ListPayoutBatchesResponse>(
        `/payout-batches?status=${encodeURIComponent(nextStatusFilter)}`
      );
      setBatches(batchesResponse.batches);

      const nextBatchId =
        selectedBatchId ??
        selectedBatch?.batch.id ??
        batchesResponse.batches[0]?.id ??
        null;

      if (!nextBatchId) {
        setSelectedBatch(null);
        setSelectedPayout(null);
        setAdjustmentForm(EMPTY_ADJUSTMENT_FORM);
        return;
      }

      const batchResponse = await apiFetch<PayoutBatchDetailResponse>(
        `/payout-batches/${nextBatchId}`
      );
      setSelectedBatch(batchResponse);

      const nextPayoutId =
        selectedPayoutId ??
        (batchResponse.batch.payouts.some(
          (p) => p.id === selectedPayout?.payout.id
        )
          ? selectedPayout?.payout.id
          : undefined) ??
        batchResponse.batch.payouts[0]?.id ??
        null;

      if (!nextPayoutId) {
        setSelectedPayout(null);
        setAdjustmentForm(EMPTY_ADJUSTMENT_FORM);
        return;
      }

      const payoutResponse = await apiFetch<PayoutDetailResponse>(
        `/payouts/${nextPayoutId}`
      );
      setSelectedPayout(payoutResponse);
      setAdjustmentForm(EMPTY_ADJUSTMENT_FORM);
    } catch (requestError) {
      setSessionEmail(null);
      setCurrentOrganization(null);
      setBatches([]);
      setSelectedBatch(null);
      setSelectedPayout(null);
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectBatch(batchId: string) {
    setSubmitting(true);
    setError(null);

    try {
      await loadPayoutState(batchStatusFilter, batchId);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSelectPayout(payoutId: string) {
    setSubmitting(true);
    setError(null);

    try {
      const response = await apiFetch<PayoutDetailResponse>(
        `/payouts/${payoutId}`
      );
      setSelectedPayout(response);
      setAdjustmentForm(EMPTY_ADJUSTMENT_FORM);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedPayout) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const payload: CreatePayoutAdjustmentRequest = {
        payout_id: selectedPayout.payout.id,
        adjustment_type: adjustmentForm.adjustment_type,
        adjustment_amount: adjustmentForm.adjustment_amount.trim(),
        reason: adjustmentForm.reason.trim(),
      };

      const response = await apiFetch<CreatePayoutAdjustmentResponse>(
        '/payout-adjustments',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      setAdjustmentForm(EMPTY_ADJUSTMENT_FORM);
      await loadPayoutState(
        batchStatusFilter,
        selectedBatch?.batch.id,
        response.adjustment.payout_id
      );
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  async function previewBatch() {
    setSubmitting(true);
    setError(null);
    try {
      const r = await apiFetch<{
        preview: { payout_count: number; publisher_payout_total: string };
      }>('/payout-batches/preview', { method: 'POST' });
      setPreview(r.preview);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }
  async function createBatch() {
    setSubmitting(true);
    setError(null);
    try {
      const r = await apiFetch<PayoutBatchDetailResponse>('/payout-batches', {
        method: 'POST',
      });
      setPreview(null);
      await loadPayoutState('all', r.batch.id);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }
  async function batchAction(
    action: 'approve' | 'export' | 'reconcile' | 'delete'
  ) {
    if (!selectedBatch) return;
    const message = {
      approve: 'Approve these payout amounts?',
      export: 'Mark this batch exported for external processing?',
      reconcile:
        'Mark this batch reconciled? Payment confirmation will remain a separate step.',
      delete:
        'Delete this draft and release its conversions for a future batch?',
    }[action];
    if (!confirm(message)) return;
    setSubmitting(true);
    setError(null);
    try {
      const id = selectedBatch.batch.id;
      await apiFetch(
        '/payout-batches/' + id + (action === 'delete' ? '' : '/' + action),
        { method: action === 'delete' ? 'DELETE' : 'POST' }
      );
      setPreview(null);
      await loadPayoutState('all', action === 'delete' ? '' : id);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  const currentRole = currentOrganization?.membership?.role ?? null;
  const canCreateAdjustment =
    currentRole === 'owner' || currentRole === 'admin';
  const canReadPayouts =
    currentRole === 'owner' ||
    currentRole === 'admin' ||
    currentRole === 'manager' ||
    currentRole === 'analyst';
  const selectedPayoutAllowsAdjustments =
    selectedPayout?.payout.batch_status === 'approved' ||
    selectedPayout?.payout.batch_status === 'exported' ||
    selectedPayout?.payout.batch_status === 'reconciled';

  const selectedBatchPayouts = useMemo(
    () => selectedBatch?.batch.payouts ?? [],
    [selectedBatch]
  );

  return (
    <Finance
      icon={Wallet}
      title="Publisher payouts"
      description="Review batches and track changes to publisher payments."
      error={error}
      needsOrg={
        !loading && !!sessionEmail && !currentOrganization?.organization
      }
    >
      {' '}
      {canReadPayouts && currentOrganization?.organization && (
        <TrafficReview
          key={currentOrganization.organization.id}
          canDecide={canCreateAdjustment}
        />
      )}
      <div className="panel-grid">
        <article className="panel">
          <h2>
            Payout batches <small>{loading ? '…' : batches.length}</small>
          </h2>
          <label className="form-field">
            <span>Status filter</span>
            <select
              className="text-input"
              value={batchStatusFilter}
              disabled={loading || submitting}
              onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                void loadPayoutState(
                  event.target.value as
                    | 'draft'
                    | 'approved'
                    | 'exported'
                    | 'reconciled'
                    | 'all'
                )
              }
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          {canCreateAdjustment && !loading && (
            <button
              className="button"
              disabled={submitting}
              onClick={() => void previewBatch()}
            >
              Preview new payout batch
            </button>
          )}
          {preview && canCreateAdjustment && (
            <div className="form-stack">
              <p>
                {preview.payout_count} eligible conversions · USD{' '}
                {preview.publisher_payout_total}
              </p>
              <small>
                Creation uses the current eligible conversions at the time of
                saving.
              </small>
              <button
                className="button button--primary"
                disabled={submitting || !preview.payout_count}
                onClick={() => void createBatch()}
              >
                Create draft batch
              </button>
            </div>
          )}
          {loading ? <p>Loading batches...</p> : null}
          {!loading && batches.length === 0 ? (
            <p className="panel__muted">
              {!canReadPayouts
                ? 'Your role cannot view payouts.'
                : batchStatusFilter === 'all'
                  ? 'No batches yet. Publisher payments will appear here once grouped into a batch.'
                  : 'No batches with this status. Try another filter.'}
            </p>
          ) : null}
          {!loading && batches.length > 0 ? (
            <div className="organization-list">
              {batches.map((batch) => (
                <button
                  className="organization-item organization-item--button"
                  key={batch.id}
                  aria-pressed={batch.id === selectedBatch?.batch.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSelectBatch(batch.id)}
                >
                  <div>
                    <strong>{batch.id}</strong>
                    <p className="panel__muted">
                      <StatusBadge status={batch.status} /> ·{' '}
                      {batch.payout_count}{' '}
                      {batch.payout_count === 1 ? 'payout' : 'payouts'} |
                      original {batch.original_publisher_total} | effective{' '}
                      {batch.effective_publisher_total}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : null}
        </article>

        <article className="panel">
          <h2>Selected batch</h2>
          {loading ? <p>Loading batch...</p> : null}
          {!loading && !selectedBatch ? (
            <p className="panel__muted">
              Select a batch to inspect its payout rows.
            </p>
          ) : null}
          {!loading && selectedBatch ? (
            <div className="form-stack">
              <div className="moneyStats">
                {[
                  ['Payouts', selectedBatch.batch.payout_count],
                  [
                    'Original total',
                    selectedBatch.batch.original_publisher_total,
                  ],
                  [
                    'Effective total',
                    selectedBatch.batch.effective_publisher_total,
                  ],
                ].map(([label, value]) => (
                  <div key={label}>
                    {label}
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
              <p>
                <StatusBadge status={selectedBatch.batch.status} />{' '}
                {selectedBatch.batch.id}
              </p>
              {canCreateAdjustment && (
                <div className="form-actions">
                  {selectedBatch.batch.status === 'draft' && (
                    <>
                      <button
                        className="button button--primary"
                        disabled={submitting}
                        onClick={() => void batchAction('approve')}
                      >
                        Approve batch
                      </button>
                      <button
                        className="button"
                        disabled={submitting}
                        onClick={() => void batchAction('delete')}
                      >
                        Delete draft
                      </button>
                    </>
                  )}
                  {selectedBatch.batch.status === 'approved' && (
                    <button
                      className="button"
                      disabled={submitting}
                      onClick={() => void batchAction('export')}
                    >
                      Mark exported
                    </button>
                  )}
                  {selectedBatch.batch.status === 'exported' && (
                    <button
                      className="button"
                      disabled={submitting}
                      onClick={() => void batchAction('reconcile')}
                    >
                      Reconcile batch
                    </button>
                  )}
                </div>
              )}
              {canCreateAdjustment &&
                selectedBatch.batch.status === 'reconciled' && (
                  <PaymentConfirmation
                    key={selectedBatch.batch.id}
                    id={selectedBatch.batch.id}
                  />
                )}
              <div className="organization-list">
                {selectedBatchPayouts.map((payout) => (
                  <button
                    className="organization-item organization-item--button"
                    key={payout.id}
                    aria-pressed={payout.id === selectedPayout?.payout.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSelectPayout(payout.id)}
                  >
                    <div>
                      <strong>{payout.offer.name ?? payout.offer.id}</strong>
                      <p className="panel__muted">
                        {payout.publisher.name ?? payout.publisher.id} |
                        original {payout.publisher_payout} | effective{' '}
                        {payout.effective_publisher_payout}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </article>
      </div>
      <article className="panel">
        <h2>Payout detail</h2>
        {loading ? <p>Loading payout...</p> : null}
        {!loading && !selectedPayout ? (
          <p className="panel__muted">
            Select a payout to inspect its immutable history.
          </p>
        ) : null}
        {!loading && selectedPayout ? (
          <div className="form-stack">
            <div className="payoutFacts">
              <p>
                <strong>Payout ID:</strong> {selectedPayout.payout.id}
              </p>
              <p>
                <strong>Original publisher payout:</strong>{' '}
                {selectedPayout.payout.original_publisher_payout}
              </p>
              <p>
                <strong>Effective publisher payout:</strong>{' '}
                {selectedPayout.payout.effective_publisher_payout}
              </p>
              <p>
                <strong>Batch status:</strong>{' '}
                {selectedPayout.payout.batch_status}
              </p>
              <p>
                <strong>Event type:</strong> {selectedPayout.payout.event_type}
              </p>
              <p>
                <strong>Source:</strong> {selectedPayout.payout.source_surface}
              </p>
            </div>

            <section className="panel">
              <h3>Adjustment history</h3>
              {selectedPayout.payout.adjustments.length === 0 ? (
                <p className="panel__muted">
                  No adjustments have been recorded for this payout.
                </p>
              ) : (
                <div className="organization-list">
                  {selectedPayout.payout.adjustments.map((adjustment) => (
                    <article className="organization-item" key={adjustment.id}>
                      <strong>
                        {adjustment.adjustment_type} adjustment{' '}
                        {adjustment.adjustment_amount}
                      </strong>
                      <p className="panel__muted">
                        Created{' '}
                        {new Date(adjustment.created_at).toLocaleString()}
                      </p>
                      <p className="panel__muted">{adjustment.reason}</p>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {canCreateAdjustment && selectedPayoutAllowsAdjustments ? (
              <form
                className="form-stack"
                onSubmit={(event) => void handleCreateAdjustment(event)}
              >
                <div className="panel-grid">
                  <label className="form-field">
                    <span>Adjustment type</span>
                    <select
                      className="text-input"
                      value={adjustmentForm.adjustment_type}
                      disabled={submitting}
                      onChange={(event) =>
                        setAdjustmentForm((previous) => ({
                          ...previous,
                          adjustment_type: event.target
                            .value as AdjustmentFormState['adjustment_type'],
                        }))
                      }
                    >
                      <option value="positive">positive</option>
                      <option value="negative">negative</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Adjustment amount</span>
                    <input
                      className="text-input"
                      value={adjustmentForm.adjustment_amount}
                      disabled={submitting}
                      onChange={(event) =>
                        setAdjustmentForm((previous) => ({
                          ...previous,
                          adjustment_amount: event.target.value,
                        }))
                      }
                      placeholder="5.00"
                      required
                    />
                  </label>
                </div>

                <label className="form-field">
                  <span>Reason</span>
                  <textarea
                    className="text-input text-area"
                    value={adjustmentForm.reason}
                    disabled={submitting}
                    onChange={(event) =>
                      setAdjustmentForm((previous) => ({
                        ...previous,
                        reason: event.target.value,
                      }))
                    }
                    rows={3}
                    required
                  />
                </label>

                <div className="form-actions">
                  <button
                    className="button button--primary"
                    type="submit"
                    disabled={submitting}
                  >
                    {submitting ? 'Saving...' : 'Create adjustment'}
                  </button>
                </div>
              </form>
            ) : canCreateAdjustment ? (
              <p className="panel__muted">
                Adjustments are available only after the payout batch leaves
                draft.
              </p>
            ) : (
              <p className="panel__muted">
                Only owner and admin memberships may create payout adjustments.
              </p>
            )}
          </div>
        ) : null}
      </article>
    </Finance>
  );
}
