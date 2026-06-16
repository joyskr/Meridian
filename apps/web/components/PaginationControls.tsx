import type { ReactNode } from 'react';

export function PaginationControls({
  page,
  totalPages,
  totalRows,
  pageSize,
  loading = false,
  disabled = false,
  onPrevious,
  onNext,
  trailing
}: {
  page: number;
  totalPages: number;
  totalRows: number;
  pageSize?: number;
  loading?: boolean;
  disabled?: boolean;
  onPrevious(): void;
  onNext(): void;
  trailing?: ReactNode;
}) {
  return (
    <div className="pagination-controls">
      <p className="pagination-controls__summary">
        Page {page} of {Math.max(1, totalPages)}. Rows: {totalRows}
        {pageSize ? ` • page size ${pageSize}` : ''}
      </p>
      <div className="pagination-controls__actions">
        {trailing}
        <button
          className="button"
          type="button"
          disabled={loading || disabled || page <= 1}
          onClick={onPrevious}
        >
          Previous
        </button>
        <button
          className="button"
          type="button"
          disabled={loading || disabled || page >= totalPages}
          onClick={onNext}
        >
          Next
        </button>
      </div>
    </div>
  );
}
