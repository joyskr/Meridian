export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="state-card state-card--loading" aria-busy="true">
      <div className="state-card__spinner" aria-hidden="true" />
      <p className="state-card__description">{label}</p>
    </div>
  );
}
