'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { SectionCard } from '../../components/SectionCard';
import { getErrorMessage } from '../../lib/api';
import { apiFetch } from '../../lib/api';

type LoginResponse = {
  user: {
    email: string;
  };
};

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

      setSuccess(`Signed in as ${response.user.email}. Redirecting to onboarding.`);
      router.push('/onboarding');
      router.refresh();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="page-shell public-page">
      <PageHeader
        eyebrow="Access"
        title="Sign in"
        description={<p>Return to your Meridian workspace using your existing account.</p>}
        actions={
          <Link className="button" href="/register">
            Create account
          </Link>
        }
      />

      <SectionCard title="Login" description="Use your work email and current password.">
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

          {error ? <div className="error-banner">{error}</div> : null}
          {success ? <div className="success-banner">{success}</div> : null}

          <div className="form-actions">
            <button className="button button--primary" type="submit" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
            <Link className="button" href="/">
              Back to landing
            </Link>
          </div>
        </form>
      </SectionCard>
    </main>
  );
}
