'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PublicAuthLayout } from '../../components/PublicAuthLayout';
import { apiFetch, getErrorMessage } from '../../lib/api';

type RegisterResponse = {
  debugVerificationLink?: string;
  user: {
    email: string;
  };
};

const REGISTER_HIGHLIGHTS = [
  {
    title: 'Free Trial Included',
    detail: 'Start with a 30-day trial and move at a pace that fits your agency.'
  },
  {
    title: 'Unlimited Operations',
    detail: 'Manage advertisers, publishers, offers, and tracking from one place.'
  },
  {
    title: 'Built-In Governance',
    detail: 'Keep work organized with audit history and role-based workflows.'
  },
  {
    title: 'Fast Support Access',
    detail: 'Use the same public support experience available to every account.'
  }
];

export function RegisterClient() {
  const router = useRouter();
  const [email, setEmail] = useState('');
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
      const response = await apiFetch<RegisterResponse>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });

      if (response.debugVerificationLink) {
        console.info('[Meridian] Verification link', response.debugVerificationLink);
        setSuccess('Test account created. Open the browser console for your verification link.');
      } else {
        setSuccess(
          `Account created for ${response.user.email}. Check your email to verify the account.`
        );
      }
      router.refresh();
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
          Create your
          <span>Meridian account</span>
        </>
      }
      description={
        <p>Set up Meridian for a new performance marketing agency and start your trial.</p>
      }
      highlights={REGISTER_HIGHLIGHTS}
      cardTitle="Create account"
      cardDescription="Use your work email and a secure password."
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

        <label className="form-field">
          <span>Password</span>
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
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
          <Link className="button" href="/login">
            Sign in
          </Link>
        </div>
      </form>
    </PublicAuthLayout>
  );
}
