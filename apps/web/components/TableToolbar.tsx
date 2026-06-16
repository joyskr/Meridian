import type { ReactNode } from 'react';

export function TableToolbar({
  search,
  filters,
  actions
}: {
  search?: ReactNode;
  filters?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="table-toolbar">
      <div className="table-toolbar__search">{search}</div>
      <div className="table-toolbar__filters">{filters}</div>
      <div className="table-toolbar__actions">{actions}</div>
    </div>
  );
}
