import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';

/** A modal form. The browser handles focus, Escape and the backdrop. */
export function Dialog({ title, children, action, danger, onSubmit, onClose, disabled, extra }: {
  title: string; children: ReactNode; action: string; danger?: boolean; disabled?: boolean; extra?: ReactNode;
  /** May throw or reject; the message is shown and the dialog stays open. */
  onSubmit: () => void | Promise<void>; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null), heading = useId();
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    // showModal focuses the first control, so move to the marked field, else the main button (Cancel when it's destructive).
    d.querySelector<HTMLElement>(danger ? '[data-cancel]' : '[data-first]')?.focus();
    if (!danger && !d.querySelector('[data-first]')) d.querySelector<HTMLElement>('[type=submit]')!.focus();
    return () => d.close();
  }, [danger]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await onSubmit(); } catch (x) { setError(x instanceof Error ? x.message : String(x)); }
    setBusy(false);
  };
  return (
    <dialog ref={ref} aria-labelledby={heading} onCancel={e => { e.preventDefault(); onClose(); }}>
      <form onSubmit={submit}>
        <h2 id={heading}>{title}</h2>
        {children}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="buttons">
          {action !== 'OK' && <button type="button" onClick={onClose} data-cancel>Cancel</button>}
          {extra}
          <button type="submit" className={danger ? 'danger' : 'primary'} disabled={disabled || busy}>{busy ? 'Working…' : action}</button>
        </div>
      </form>
    </dialog>
  );
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>;
