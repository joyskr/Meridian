'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { PublicAuthLayout } from '../../components/PublicAuthLayout';
import { apiFetch, getErrorMessage } from '../../lib/api';

type PasswordResetRequestResponse = {
  accepted: true;
};

const FORGOT_PASSWORD_HIGHLIGHTS = [
  {
    title: 'Fast recovery',
    detail: 'Request a reset link and return to the same Meridian workspace.'
  },
  {
    title: 'Private by design',
    detail: 'We never reveal whether an email address exists.'
  },
  {
    title: 'Support ready',
    detail: 'If you need help, the support page stays available from the same public site.'
  }
];

export function ForgotPasswordClient() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      await apiFetch<PasswordResetRequestResponse>('/auth/password-reset/request', {
        method: 'POST',
        body: JSON.stringify({ email })
      });

      setSuccess('If that account exists, a password reset email has been sent.');
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicAuthLayout
      eyebrow=""
      title={
        <>
          Reset your
          <span>Meridian password</span>
        </>
      }
      description={
        <p>Use your work email to request a reset link and regain access to your workspace.</p>
      }
      highlights={FORGOT_PASSWORD_HIGHLIGHTS}
      cardTitle="Forgot password"
      cardDescription="Enter your work email and we'll send a reset link if the account exists."
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        <label className="form-field">
          <span>Email</span>
          <input
            className="text-input"
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        {error ? <div className="error-banner">{error}</div> : null}
        {success ? <div className="success-banner">{success}</div> : null}

        <div className="form-actions">
          <button className="button button--primary" type="submit" disabled={submitting}>
            {submitting ? 'Sending reset email...' : 'Send reset email'}
          </button>
          <Link className="button" href="/login">
            Back to Sign In
          </Link>
        </div>
      </form>
    </PublicAuthLayout>
  );
}
