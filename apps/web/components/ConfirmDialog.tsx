import type { ReactNode } from 'react';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmTone = 'danger',
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmTone?: 'primary' | 'danger';
  onConfirm(): void;
  onCancel(): void;
}) {
  if (!open) {
    return null;
  }

  return (
    <div className="confirm-dialog-backdrop" role="presentation" onClick={onCancel}>
      <div
        aria-modal="true"
        className="confirm-dialog"
        role="dialog"
        onClick={(event) => event.stopPropagation()}
      >
        <h3 className="confirm-dialog__title">{title}</h3>
        <div className="confirm-dialog__description">{description}</div>
        <div className="confirm-dialog__actions">
          <button className="button" type="button" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            className={
              confirmTone === 'danger' ? 'button button--danger' : 'button button--primary'
            }
            type="button"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
