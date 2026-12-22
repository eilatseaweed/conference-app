import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  title: string;
  onClose: () => void;
  /** Resolves to true when saved; the dialog then closes. */
  onSubmit: (form: FormData) => Promise<boolean>;
  onDelete?: { confirm: string; run: () => Promise<boolean> };
  submitLabel?: string;
  children: ReactNode;
};

export function Dialog({ title, onClose, onSubmit, onDelete, submitLabel = "שמירה", children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  async function perform(action: () => Promise<boolean>) {
    setBusy(true);
    const ok = await action();
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <dialog ref={ref} aria-label={title}
      onCancel={(e) => {
        // Leaving the camera or file picker also sends "cancel", from the input inside the form.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!busy) onClose();
      }}
      // The browser may close it without asking first, for example on a repeated "back".
      onClose={(e) => { if (e.target === e.currentTarget && !e.currentTarget.open) onClose(); }}>
      <form onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); void perform(() => onSubmit(form)); }}>
        <h2>{title}</h2>
        {children}
        <div className="actions">
          <button className="primary" disabled={busy}>{busy ? "שומר…" : submitLabel}</button>
          <button type="button" disabled={busy} onClick={onClose}>ביטול</button>
          {onDelete && (
            <button type="button" className="danger" disabled={busy}
              onClick={() => { if (confirm(onDelete.confirm)) void perform(onDelete.run); }}>מחיקה</button>
          )}
        </div>
      </form>
    </dialog>
  );
}
