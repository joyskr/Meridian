'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PublicAuthLayout } from '../../components/PublicAuthLayout';
import { getErrorMessage, apiFetch } from '../../lib/api';
import { resolvePostLoginDestination } from '../../lib/post-login-routing';

type LoginResponse = {
  user: {
    email: string;
  };
};

const LOGIN_HIGHLIGHTS = [
  {
    title: 'Conversion Tracking',
    detail: 'Review live performance from click through conversion.'
  },
  {
    title: 'Payout Automation',
    detail: 'Keep batches, rows, and adjustments organized in one place.'
  },
  {
    title: 'Reporting',
    detail: 'Work from the same operational data your team already trusts.'
  },
  {
    title: 'Team Collaboration',
    detail: 'Stay aligned with owners, admins, managers, and analysts.'
  }
];

export function LoginClient() {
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
      const response = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });

      const destination = await resolvePostLoginDestination({
        baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001',
        email: response.user.email,
        platformAdminEmails: process.env.NEXT_PUBLIC_PLATFORM_ADMIN_EMAILS ?? ''
      });
      setSuccess(
        destination === '/internal'
          ? `Signed in as ${response.user.email}. Redirecting to the Ops console.`
          : `Signed in as ${response.user.email}. Redirecting to onboarding.`
      );
      router.push(destination);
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
          Sign in to your
          <span>Meridian workspace</span>
        </>
      }
      description={
        <p>
          Return to the same agency-first platform you use to manage advertiser and publisher
          partnerships.
        </p>
      }
      highlights={LOGIN_HIGHLIGHTS}
      cardTitle="Sign in"
      cardDescription="Use your work email and current password."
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
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>

        <div className="public-auth__inline-links">
          <Link href="/forgot-password">Forgot Password</Link>
          <Link href="/register">Create Account</Link>
        </div>

        {error ? <div className="error-banner">{error}</div> : null}
        {success ? <div className="success-banner">{success}</div> : null}

        <div className="form-actions">
          <button className="button button--primary" type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </form>
    </PublicAuthLayout>
  );
}
