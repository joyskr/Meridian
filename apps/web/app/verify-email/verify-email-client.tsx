'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { PublicAuthLayout } from '../../components/PublicAuthLayout';
import { apiFetch, getErrorMessage } from '../../lib/api';

type VerifyEmailResponse = {
  user: {
    email: string;
  };
};

type VerifyEmailClientProps = {
  initialToken: string;
};

const VERIFY_EMAIL_HIGHLIGHTS = [
  {
    title: 'Quick confirmation',
    detail: 'Verify the email address tied to your Meridian account.'
  },
  {
    title: 'Workspace access',
    detail: 'Use the same public sign-in flow once your email is confirmed.'
  },
  {
    title: 'Need another link?',
    detail: 'If you need to restart the process, return to account creation.'
  }
];

export function VerifyEmailClient({ initialToken }: VerifyEmailClientProps) {
  const [token, setToken] = useState(initialToken);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const autoSubmitAttempted = useRef(false);

  const verify = useCallback(async (tokenValue: string) => {
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await apiFetch<VerifyEmailResponse>('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: tokenValue })
      });

      setSuccess(`Email verified for ${response.user.email}. You can sign in now.`);
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }, []);

  useEffect(() => {
    if (initialToken && !autoSubmitAttempted.current) {
      autoSubmitAttempted.current = true;
      void verify(initialToken);
    }
  }, [initialToken, verify]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await verify(token);
  }

  return (
    <PublicAuthLayout
      eyebrow="Access"
      title={
        <>
          Verify your
          <span>Meridian email</span>
        </>
      }
      description={<p>Confirm your work email and continue into the public Meridian experience.</p>}
      highlights={VERIFY_EMAIL_HIGHLIGHTS}
      cardTitle="Verify email"
      cardDescription="Paste the verification token from your email or let the page verify it automatically."
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        <label className="form-field">
          <span>Verification token</span>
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

        <p className="public-auth__helper">
          Once verified, you can sign in with the same email and password you used to register.
        </p>

        {error ? <div className="error-banner">{error}</div> : null}
        {success ? <div className="success-banner">{success}</div> : null}

        <div className="form-actions">
          <button className="button button--primary" type="submit" disabled={submitting}>
            {submitting ? 'Verifying email...' : 'Verify email'}
          </button>
          <Link className="button" href="/login">
            Back to Sign In
          </Link>
        </div>

        <div className="public-auth__secondary-actions">
          <Link className="button button--ghost" href="/register">
            Resend Email
          </Link>
        </div>
      </form>
    </PublicAuthLayout>
  );
}
