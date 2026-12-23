import { useId, useRef, useState } from 'react';
import { XIcon } from '@primer/octicons-react';
import useModalFocus from '../hooks/useModalFocus.js';

export default function Dialog({ label, descriptionId = undefined, onClose, initialFocusRef = undefined, className = '', children }) {
  const dialogRef = useRef(null);
  const startedOutside = useRef(false);
  useModalFocus(dialogRef, initialFocusRef);

  return (
    <dialog
      className={'pw-dialog ' + className}
      ref={dialogRef}
      aria-label={label}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.stopPropagation();
        event.preventDefault();
        onClose?.();
      }}
      onPointerDown={(event) => {
        startedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (startedOutside.current && event.target === event.currentTarget) onClose?.();
        startedOutside.current = false;
      }}
    >
      <div className="pw-frame">{children}</div>
    </dialog>
  );
}

export function PanelHeader({ title, room, onClose }) {
  return (
    <header className="pw-heading">
      <div>
        <span className="pw-room">#{room}</span>
        <h2>{title}</h2>
      </div>
      <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
        <XIcon size={18} />
      </button>
    </header>
  );
}

export function ConfirmDialog({ title, action, pending, onCancel, onConfirm, children }) {
  const descriptionId = useId();
  const cancelRef = useRef(null);
  const headingRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    if (busy) return;
    headingRef.current.focus();
    setBusy(true);
    setError('');
    try {
      await onConfirm();
    } catch (err) {
      setError(err.message || 'Please try again.');
      setBusy(false);
    }
  };

  return (
    <Dialog
      className="pw-confirm"
      label={title}
      descriptionId={descriptionId}
      initialFocusRef={cancelRef}
      onClose={busy ? undefined : onCancel}
    >
      <h2 ref={headingRef} tabIndex={-1}>{title}</h2>
      <p id={descriptionId}>{children}</p>
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="pw-confirm-actions">
        <button type="button" className="btn" ref={cancelRef} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn pw-destructive" onClick={confirm} disabled={busy}>
          {busy ? pending : action}
        </button>
      </div>
    </Dialog>
  );
}
