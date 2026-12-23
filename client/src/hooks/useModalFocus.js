import { useLayoutEffect } from 'react';

// showModal makes the background inert and remembers the opener. Layout
// cleanup closes the dialog while it is still attached, including in StrictMode.
export default function useModalFocus(dialogRef, initialFocusRef) {
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    initialFocusRef?.current?.focus({ preventScroll: true });
    return () => dialog.close();
  }, [dialogRef, initialFocusRef]);
}
