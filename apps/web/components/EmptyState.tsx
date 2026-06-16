import type { ReactNode } from 'react';

export function EmptyState({
  title,
  description,
  action
}: {
  title: string;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="state-card state-card--empty">
      <h3 className="state-card__title">{title}</h3>
      <div className="state-card__description">{description}</div>
      {action ? <div className="state-card__actions">{action}</div> : null}
    </div>
  );
}
