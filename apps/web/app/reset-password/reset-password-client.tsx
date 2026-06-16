'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { PublicAuthLayout } from '../../components/PublicAuthLayout';
import { apiFetch, getErrorMessage } from '../../lib/api';

type PasswordResetCompletionResponse = {
  user: {
    email: string;
  };
};

type ResetPasswordClientProps = {
  initialToken: string;
};

const RESET_PASSWORD_HIGHLIGHTS = [
  {
    title: 'Secure access',
    detail: 'Choose a new password and return to Meridian with confidence.'
  },
  {
    title: 'No hidden steps',
    detail: 'Use the token from your email directly on this page.'
  },
  {
    title: 'Workspace ready',
    detail: 'Once updated, sign back in and continue managing agency operations.'
  }
];

export function ResetPasswordClient({ initialToken }: ResetPasswordClientProps) {
  const [token, setToken] = useState(initialToken);
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await apiFetch<PasswordResetCompletionResponse>('/auth/password-reset/reset', {
        method: 'POST',
        body: JSON.stringify({ token, password })
      });

      setSuccess(`Password updated for ${response.user.email}. You can sign in again now.`);
      setPassword('');
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicAuthLayout
      eyebrow="Access"
      title={
        <>
          Choose a new
          <span>Meridian password</span>
        </>
      }
      description={
        <p>Use the reset token from your email to secure your account and return to work.</p>
      }
      highlights={RESET_PASSWORD_HIGHLIGHTS}
      cardTitle="Reset password"
      cardDescription="Enter the reset token from your email and choose a new password."
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        <label className="form-field">
          <span>Reset token</span>
          <input
            className="text-input"
            type="text"
            name="token"
            autoComplete="one-time-code"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            required
          />
        </label>

        <label className="form-field">
          <span>New password</span>
          <input
            className="text-input"
            type="password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>

        {error ? <div className="error-banner">{error}</div> : null}
        {success ? <div className="success-banner">{success}</div> : null}

        <div className="form-actions">
          <button className="button button--primary" type="submit" disabled={submitting}>
            {submitting ? 'Updating password...' : 'Update password'}
          </button>
          <Link className="button" href="/login">
            Back to Sign In
          </Link>
        </div>
      </form>
    </PublicAuthLayout>
  );
}
