'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '../../components/PageHeader';
import { SectionCard } from '../../components/SectionCard';
import { getErrorMessage } from '../../lib/api';
import { apiFetch } from '../../lib/api';

type RegisterResponse = {
  user: {
    email: string;
  };
};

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

      setSuccess(
        `Account created for ${response.user.email}. Check your email to verify the account.`
      );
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
        title="Create account"
        description={<p>Set up a Meridian account for a new organization.</p>}
        actions={
          <Link className="button" href="/login">
            Sign in
          </Link>
        }
      />

      <SectionCard title="Register" description="Use your work email and a secure password.">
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
            <Link className="button" href="/">
              Back to landing
            </Link>
          </div>
        </form>
      </SectionCard>
    </main>
  );
}
