'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getErrorMessage } from '../../lib/api';
import { ArrowRight, KeyRound } from 'lucide-react';
export function PortalAuth({ activate = false }: { activate?: boolean }) {
  const token = useRef('');
  const [id, setId] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [ready, setReady] = useState(false);
  const router = useRouter();
  useEffect(() => {
    if (activate) {
      if (location.hash) {
        token.current = location.hash.slice(1);
        history.replaceState(history.state, '', location.pathname);
      }
      if (!token.current)
        setError('Open the full link from your agency to set your password.');
    } else setId(new URLSearchParams(location.search).get('id') ?? '');
  }, [activate]);
  const setup = activate && !ready;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = new FormData(e.currentTarget),
      password = String(form.get('password'));
    if (setup && password !== form.get('confirm')) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      if (setup) {
        const result = await apiFetch<{ publisher_id: string }>(
          '/publisher/activate',
          {
            method: 'POST',
            body: JSON.stringify({ token: token.current, password }),
          }
        );
        token.current = '';
        setId(result.publisher_id);
        setReady(true);
      } else {
        await apiFetch('/publisher/login', {
          method: 'POST',
          body: JSON.stringify({
            publisher_id: id,
            email: form.get('email'),
            password,
          }),
        });
        router.replace('/publisher');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="pubAuth">
      <KeyRound size={26} color="#167565" />
      <h1>{setup ? 'Set your password' : 'Publisher sign in'}</h1>
      <p>
        {setup
          ? 'Use 10 or more characters. This link can be used once.'
          : ready
            ? 'Password saved. Keep the publisher ID below for future sign-ins.'
            : 'Use the publisher ID and email from your agency invitation.'}
      </p>
      <form key={String(setup)} onSubmit={submit}>
        {!setup && (
          <>
            <label>
              Publisher ID
              <input
                required
                value={id}
                onChange={(e) => setId(e.target.value)}
                placeholder="pub_…"
                autoComplete="off"
              />
            </label>
            <label>
              Login email
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </label>
          </>
        )}
        <label>
          {setup ? 'New password' : 'Password'}
          <input
            name="password"
            type="password"
            minLength={10}
            maxLength={72}
            autoComplete={setup ? 'new-password' : 'current-password'}
            required
          />
        </label>
        {setup && (
          <label>
            Confirm password
            <input
              name="confirm"
              type="password"
              autoComplete="new-password"
              required
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>
          {busy ? 'Please wait…' : setup ? 'Save password' : 'Sign in'}{' '}
          <ArrowRight size={17} />
        </button>
      </form>
      <small>
        Need help? Contact your agency for a new invitation or password reset
        link.
      </small>
    </section>
  );
}
