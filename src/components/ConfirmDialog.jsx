import { useId } from 'react';
import Modal from './Modal';

export default function ConfirmDialog({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', busy, confirmDisabled = false, onConfirm, onCancel, children }) {
  const titleId = useId();
  return (
    <Modal labelledBy={titleId} onRequestClose={onCancel}>
      <h2 className="modal-title" id={titleId}>{title}</h2>
      <p style={{ fontSize: 13.5, lineHeight: 1.6, color: 'var(--color-text)' }}>{message}</p>
      {children}
      <div className="modal-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </button>
        <button type="button" className="btn btn-primary" onClick={onConfirm} disabled={busy || confirmDisabled}>
          {busy ? 'Working…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
