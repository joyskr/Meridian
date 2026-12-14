import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ErrorState } from './ErrorState';
import './finance.css';

export function Finance({
  icon: Icon,
  title,
  description,
  error,
  needsOrg,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  error: string | null;
  needsOrg: boolean;
  children: ReactNode;
}) {
  return (
    <section className="finance">
      <header className="financeHeading">
        <span>
          <Icon size={23} />
        </span>
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </header>
      {error && <ErrorState message={error} />}
      {needsOrg ? (
        <Link className="panel" href="/onboarding">
          Select an organization to continue →
        </Link>
      ) : (
        children
      )}
    </section>
  );
}
