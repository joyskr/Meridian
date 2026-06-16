export function StatusBadge({
  status,
  tone
}: {
  status: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger' | 'info';
}) {
  const normalized = tone ?? toneFromStatus(status);

  return (
    <span className={`status-badge status-badge--${normalized}`}>
      {formatStatus(status)}
    </span>
  );
}

function toneFromStatus(status: string) {
  const value = status.toLowerCase();

  if (
    value === 'active' ||
    value === 'approved' ||
    value === 'exported' ||
    value === 'reconciled' ||
    value === 'positive'
  ) {
    return 'positive';
  }

  if (value === 'paused' || value === 'draft' || value === 'trialing' || value === 'manager') {
    return 'warning';
  }

  if (
    value === 'archived' ||
    value === 'rejected' ||
    value === 'expired' ||
    value === 'cancelled' ||
    value === 'suspended' ||
    value === 'negative' ||
    value === 'deactivated'
  ) {
    return 'danger';
  }

  if (value === 'viewer' || value === 'analyst') {
    return 'info';
  }

  return 'neutral';
}

function formatStatus(status: string) {
  return status.replace(/_/g, ' ');
}
