import type { ReactNode } from 'react';

export function SectionCard({
  title,
  description,
  actions,
  children,
  dense = false
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  dense?: boolean;
}) {
  return (
    <section className={dense ? 'section-card section-card--dense' : 'section-card'}>
      {title || description || actions ? (
        <div className="section-card__header">
          <div className="section-card__heading">
            {title ? <h2 className="section-card__title">{title}</h2> : null}
            {description ? <div className="section-card__description">{description}</div> : null}
          </div>
          {actions ? <div className="section-card__actions">{actions}</div> : null}
        </div>
      ) : null}
      <div className="section-card__body">{children}</div>
    </section>
  );
}
