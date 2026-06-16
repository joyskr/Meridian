import Link from 'next/link';
import type { ReactNode } from 'react';

export function StatCard({
  label,
  value,
  detail,
  href
}: {
  label: string;
  value: ReactNode;
  detail: ReactNode;
  href?: string;
}) {
  const content = (
    <>
      <p className="stat-card__label">{label}</p>
      <p className="stat-card__value">{value}</p>
      <div className="stat-card__detail">{detail}</div>
    </>
  );

  if (!href) {
    return <article className="stat-card">{content}</article>;
  }

  return (
    <Link className="stat-card stat-card--link" href={href}>
      {content}
    </Link>
  );
}
