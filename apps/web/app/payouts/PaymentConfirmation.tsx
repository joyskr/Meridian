'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, getErrorMessage } from '../../lib/api';
type Confirmation = {
  id: string;
  reference: string;
  amount: string;
  payment_date: string;
  confirmed_at: string;
};
export function PaymentConfirmation({ id }: { id: string }) {
  const path = '/payout-batches/' + id;
  const [confirmation, setConfirmation] = useState<Confirmation | null>(),
    [date, setDate] = useState(new Date().toISOString().slice(0, 10)),
    [reference, setReference] = useState(''),
    [checked, setChecked] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    apiFetch<{ confirmation: Confirmation | null }>(
      path + '/payment-confirmation'
    )
      .then((r) => {
        if (live) setConfirmation(r.confirmation);
      })
      .catch((e) => {
        if (live) setError(getErrorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [path]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!checked) return;
    if (
      !confirm(
        'Record the completed payment for every publisher in this batch? The recorded amounts cannot be changed.'
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch<{ confirmation: Confirmation }>(
        path + '/confirm-payment',
        {
          method: 'POST',
          body: JSON.stringify({ payment_date: date, reference }),
        }
      );
      setConfirmation(result.confirmation);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="paymentConfirmation">
      <h3>Payment confirmation</h3>
      {error && <p role="alert">{error}</p>}
      {confirmation === undefined ? (
        <p>Loading confirmation…</p>
      ) : confirmation ? (
        <>
          <p role="status">Payment confirmed · USD {confirmation.amount}</p>
          <p>Payment date · {confirmation.payment_date}</p>
          <p>Reference · {confirmation.reference}</p>
          <small>
            Later adjustments remain separate from this recorded amount.
          </small>
        </>
      ) : (
        <>
          <p>
            Confirm after completing the external payments to all publishers in
            this batch. This records the payment in Meridian.
          </p>
          <form className="form-stack" onSubmit={submit}>
            <fieldset disabled={busy}>
              <label>
                Payment date
                <input
                  className="text-input"
                  type="date"
                  value={date}
                  max={new Date().toISOString().slice(0, 10)}
                  required
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <label>
                Payment reference
                <input
                  className="text-input"
                  value={reference}
                  required
                  maxLength={160}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Bank batch or payment file reference"
                />
              </label>
              <small>
                The reference is visible to agency owners and admins.
              </small>
              <label>
                <input
                  type="checkbox"
                  required
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                />{' '}
                External payments are complete and the batch amounts are
                correct.
              </label>
              <button
                className="button button--primary"
                disabled={!checked || busy}
              >
                {busy ? 'Confirming…' : 'Confirm completed payment'}
              </button>
            </fieldset>
          </form>
        </>
      )}
    </section>
  );
}
