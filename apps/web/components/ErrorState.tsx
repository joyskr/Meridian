import type { ReactNode } from 'react';

export function ErrorState({
  title = 'Something went wrong',
  message,
  action
}: {
  title?: string;
  message: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="state-card state-card--error" role="alert">
      <h3 className="state-card__title">{title}</h3>
      <div className="state-card__description">{message}</div>
      {action ? <div className="state-card__actions">{action}</div> : null}
    </div>
  );
}
