'use client';

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  CurrentOrganizationResponse,
  CreatePayoutAdjustmentRequest,
  CreatePayoutAdjustmentResponse,
  ListPayoutBatchesResponse,
  PayoutBatchDetailResponse,
  PayoutDetailResponse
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
  reason: ''
};

const STATUS_OPTIONS: Array<'draft' | 'approved' | 'exported' | 'reconciled' | 'all'> = [
  'all',
  'draft',
  'approved',
  'exported',
  'reconciled'
];

export function PayoutsClient() {
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [currentOrganization, setCurrentOrganization] = useState<CurrentOrganizationResponse | null>(null);
  const [batches, setBatches] = useState<ListPayoutBatchesResponse['batches']>([]);
  const [selectedBatch, setSelectedBatch] = useState<PayoutBatchDetailResponse | null>(null);
  const [selectedPayout, setSelectedPayout] = useState<PayoutDetailResponse | null>(null);
  const [batchStatusFilter, setBatchStatusFilter] = useState<'draft' | 'approved' | 'exported' | 'reconciled' | 'all'>(
    'all'
  );
  const [adjustmentForm, setAdjustmentForm] = useState<AdjustmentFormState>(EMPTY_ADJUSTMENT_FORM);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadPayoutState();
  }, []);

  async function loadPayoutState(
    nextStatusFilter: 'draft' | 'approved' | 'exported' | 'reconciled' | 'all' = batchStatusFilter,
    selectedBatchId?: string,
    selectedPayoutId?: string
  ) {
    setLoading(true);
    setError(null);

    try {
      const [sessionResponse, currentResponse] = await Promise.all([
        apiFetch<SessionResponse>('/auth/session'),
        apiFetch<CurrentOrganizationResponse>('/organizations/current')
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
        selectedBatchId ?? selectedBatch?.batch.id ?? batchesResponse.batches[0]?.id ?? null;

      if (!nextBatchId) {
        setSelectedBatch(null);
        setSelectedPayout(null);
        setAdjustmentForm(EMPTY_ADJUSTMENT_FORM);
        return;
      }

      const batchResponse = await apiFetch<PayoutBatchDetailResponse>(`/payout-batches/${nextBatchId}`);
      setSelectedBatch(batchResponse);

      const nextPayoutId =
        selectedPayoutId ??
        selectedPayout?.payout.id ??
        batchResponse.batch.payouts[0]?.id ??
        null;

      if (!nextPayoutId) {
        setSelectedPayout(null);
        setAdjustmentForm(EMPTY_ADJUSTMENT_FORM);
        return;
      }

      const payoutResponse = await apiFetch<PayoutDetailResponse>(`/payouts/${nextPayoutId}`);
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
      const response = await apiFetch<PayoutDetailResponse>(`/payouts/${payoutId}`);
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
        reason: adjustmentForm.reason.trim()
      };

      const response = await apiFetch<CreatePayoutAdjustmentResponse>('/payout-adjustments', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      setAdjustmentForm(EMPTY_ADJUSTMENT_FORM);
      await loadPayoutState(batchStatusFilter, selectedBatch?.batch.id, response.adjustment.payout_id);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  const currentRole = currentOrganization?.membership?.role ?? null;
  const canCreateAdjustment = currentRole === 'owner' || currentRole === 'admin';
  const canReadPayouts =
    currentRole === 'owner' || currentRole === 'admin' || currentRole === 'manager' || currentRole === 'analyst';
  const selectedPayoutAllowsAdjustments =
    selectedPayout?.payout.batch_status === 'approved' ||
    selectedPayout?.payout.batch_status === 'exported' ||
    selectedPayout?.payout.batch_status === 'reconciled';

  const selectedBatchPayouts = useMemo(() => selectedBatch?.batch.payouts ?? [], [selectedBatch]);

  return (
    <main className="page-shell">
      <section className="hero">
        <div className="hero__content">
          <p className="hero__eyebrow">Phase 7.2</p>
          <h1 className="hero__title">Payout adjustments.</h1>
          <p className="hero__copy">
            Adjustments are append-only correction records. They preserve payout history, keep the original
            payout snapshot intact, and expose effective publisher payout only as a derived value.
          </p>

          <div className="panel-grid">
            <article className="panel">
              <h2>Session</h2>
              {loading ? <p>Loading session...</p> : <p>{sessionEmail ?? 'No authenticated API session.'}</p>}
              <p className="panel__muted">Current role: {currentRole ?? 'No active organization'}</p>
            </article>

            <article className="panel">
              <h2>Current Organization</h2>
              {loading ? <p>Loading organization...</p> : null}
              {!loading && currentOrganization?.organization ? (
                <>
                  <p>{currentOrganization.organization.name}</p>
                  <p className="panel__muted">
                    Payout reads: {canReadPayouts ? 'allowed' : 'denied'}
                    {' | '}
                    Adjustment writes: {canCreateAdjustment ? 'owner/admin only after draft' : 'read-only'}
                  </p>
                </>
              ) : null}
            </article>
          </div>

          <div className="panel-grid">
            <article className="panel">
              <h2>Payout batches</h2>
              <label className="form-field">
                <span>Status filter</span>
                <select
                  className="text-input"
                  value={batchStatusFilter}
                  disabled={loading || submitting}
                  onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                    void loadPayoutState(
                      event.target.value as 'draft' | 'approved' | 'exported' | 'reconciled' | 'all'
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

              {loading ? <p>Loading batches...</p> : null}
              {!loading && batches.length === 0 ? (
                <p className="panel__muted">No payout batches match the current filter.</p>
              ) : null}
              {!loading && batches.length > 0 ? (
                <div className="organization-list">
                  {batches.map((batch) => (
                    <button
                      className="organization-item organization-item--button"
                      key={batch.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSelectBatch(batch.id)}
                    >
                      <div>
                        <strong>{batch.id}</strong>
                        <p className="panel__muted">
                          {batch.status} | {batch.payout_count} payouts | original {batch.original_publisher_total} | effective{' '}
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
                <p className="panel__muted">Select a batch to inspect its payout rows.</p>
              ) : null}
              {!loading && selectedBatch ? (
                <div className="form-stack">
                  <div className="detail-list">
                    <p>
                      <strong>Batch ID:</strong> {selectedBatch.batch.id}
                    </p>
                    <p>
                      <strong>Status:</strong> {selectedBatch.batch.status}
                    </p>
                    <p>
                      <strong>Payout count:</strong> {selectedBatch.batch.payout_count}
                    </p>
                    <p>
                      <strong>Original publisher total:</strong> {selectedBatch.batch.original_publisher_total}
                    </p>
                    <p>
                      <strong>Effective publisher total:</strong> {selectedBatch.batch.effective_publisher_total}
                    </p>
                  </div>

                  <div className="organization-list">
                    {selectedBatchPayouts.map((payout) => (
                      <button
                        className="organization-item organization-item--button"
                        key={payout.id}
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSelectPayout(payout.id)}
                      >
                        <div>
                          <strong>{payout.offer.name ?? payout.offer.id}</strong>
                          <p className="panel__muted">
                            {payout.publisher.name ?? payout.publisher.id} | original {payout.publisher_payout} | effective{' '}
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
              <p className="panel__muted">Select a payout to inspect its immutable history.</p>
            ) : null}
            {!loading && selectedPayout ? (
              <div className="form-stack">
                <div className="detail-list">
                  <p>
                    <strong>Payout ID:</strong> {selectedPayout.payout.id}
                  </p>
                  <p>
                    <strong>Original publisher payout:</strong> {selectedPayout.payout.original_publisher_payout}
                  </p>
                  <p>
                    <strong>Effective publisher payout:</strong>{' '}
                    {selectedPayout.payout.effective_publisher_payout}
                  </p>
                  <p>
                    <strong>Batch status:</strong> {selectedPayout.payout.batch_status}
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
                    <p className="panel__muted">No adjustments have been recorded for this payout.</p>
                  ) : (
                    <div className="organization-list">
                      {selectedPayout.payout.adjustments.map((adjustment) => (
                        <article className="organization-item" key={adjustment.id}>
                          <strong>
                            {adjustment.adjustment_type} adjustment {adjustment.adjustment_amount}
                          </strong>
                          <p className="panel__muted">
                            Created {new Date(adjustment.created_at).toLocaleString()}
                          </p>
                          <p className="panel__muted">{adjustment.reason}</p>
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                {canCreateAdjustment && selectedPayoutAllowsAdjustments ? (
                  <form className="form-stack" onSubmit={(event) => void handleCreateAdjustment(event)}>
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
                              adjustment_type: event.target.value as AdjustmentFormState['adjustment_type']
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
                              adjustment_amount: event.target.value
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
                            reason: event.target.value
                          }))
                        }
                        rows={3}
                        required
                      />
                    </label>

                    <div className="form-actions">
                      <button className="button button--primary" type="submit" disabled={submitting}>
                        {submitting ? 'Saving...' : 'Create adjustment'}
                      </button>
                    </div>
                  </form>
                ) : canCreateAdjustment ? (
                  <p className="panel__muted">
                    Adjustments are available only after the payout batch leaves draft.
                  </p>
                ) : (
                  <p className="panel__muted">Only owner and admin memberships may create payout adjustments.</p>
                )}
              </div>
            ) : null}
          </article>

          {error ? <p className="error-banner">{error}</p> : null}
        </div>
      </section>
    </main>
  );
}
