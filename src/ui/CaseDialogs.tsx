import { useState } from 'react';
import type { Case } from '../engine/types';
import { caseName, newCase, type CaseDetails } from '../store/cases';
import { store } from '../store/store';
import { canEncrypt, exportCases, exportFileName, MIN_PASSPHRASE, openExport, planImport } from '../store/transfer';
import { Dialog, Field } from './Dialog';

export function CaseDialog({ existing, onClose }: { existing?: Case; onClose: () => void }) {
  const [d, setD] = useState<CaseDetails>({ last: '', first: '', middle: '', caseNo: '', status: 'Open', ...pick(existing) });
  const text = (key: 'last' | 'first' | 'middle' | 'caseNo', label: string, focus = false) => (
    <Field label={label}><input value={d[key] ?? ''} data-first={focus || undefined} autoComplete="off" spellCheck={false} onChange={e => setD({ ...d, [key]: e.target.value })} /></Field>);
  const save = () => {
    const clean: CaseDetails = { last: d.last.trim(), first: d.first.trim(), middle: d.middle?.trim() || undefined, caseNo: d.caseNo?.trim() || undefined, status: d.status };
    // Only the details change, on top of whatever the case holds now.
    const now = existing && store.get().cases.find(c => c.id === existing.id);
    void store.put(now ? { ...now, ...clean } : newCase(clean));
    onClose();
  };
  return (
    <Dialog title={existing ? 'Edit case' : 'Add case'} action={existing ? 'Save' : 'Add case'} disabled={!d.last.trim() && !d.caseNo?.trim()} onSubmit={save} onClose={onClose}>
      {text('last', 'Last name', true)}{text('first', 'First name')}{text('middle', 'Middle name')}{text('caseNo', 'Case number')}
      <Field label="Status"><select value={d.status} onChange={e => setD({ ...d, status: e.target.value as Case['status'] })}><option>Open</option><option>Closed</option></select></Field>
      <p className="muted small">A last name or a case number is required.</p>
    </Dialog>
  );
}
const pick = (c?: Case): Partial<CaseDetails> => (c ? { last: c.last, first: c.first, middle: c.middle ?? '', caseNo: c.caseNo ?? '', status: c.status } : {});

export function DeleteDialog({ target, onClose }: { target: Case; onClose: () => void }) {
  return (
    <Dialog title="Delete this case?" action="Delete case" danger onSubmit={() => { void store.remove(target.id); onClose(); }} onClose={onClose}>
      <p><strong>{caseName(target)}</strong>{target.caseNo ? ` (${target.caseNo})` : ''} and its {target.scenarios.length === 1 ? 'scenario' : `${target.scenarios.length} scenarios`} will be deleted from this browser. This can't be undone.</p>
    </Dialog>
  );
}

export function ExportDialog({ cases, onClose, onDone }: { cases: Case[]; onClose: () => void; onDone: (message: string) => void }) {
  const able = canEncrypt();
  const [lock, setLock] = useState(able), [pass, setPass] = useState(''), [again, setAgain] = useState('');
  const save = async () => {
    if (lock && pass !== again) throw new Error("The passphrases don't match.");
    const url = URL.createObjectURL(new Blob([await exportCases(cases, lock ? pass : undefined)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: exportFileName() });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    onDone(`Exported ${plural(cases.length)}. Check your downloads folder.`);
    onClose();
  };
  return (
    <Dialog title={`Export ${plural(cases.length)}`} action="Export" disabled={lock && pass.length < MIN_PASSPHRASE} onSubmit={save} onClose={onClose}>
      <label className="check"><input type="checkbox" checked={lock} disabled={!able} onChange={e => setLock(e.target.checked)} />Encrypt with a passphrase</label>
      {lock ? <>
        <Field label={`Passphrase (at least ${MIN_PASSPHRASE} characters)`}><input type="password" autoComplete="new-password" data-first value={pass} onChange={e => setPass(e.target.value)} /></Field>
        <Field label="Repeat it"><input type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></Field>
        <p><strong>A lost passphrase can't be recovered.</strong></p>
      </> : <p>{able ? '' : "This browser can't encrypt here. "}Anyone who gets this file can read the client names and case details in it.</p>}
    </Dialog>
  );
}

/** Asks for the passphrase if needed, then shows what will change before anything does. */
export function ImportDialog({ text, onClose, onDone }: { text: string; onClose: () => void; onDone: (message: string) => void }) {
  const [opened] = useState(() => { try { return openExport(text); } catch (e) { return e as Error; } });
  const [incoming, setIncoming] = useState<Case[] | null>(!(opened instanceof Error) && !opened.encrypted ? opened.cases : null);
  const [pass, setPass] = useState('');

  if (opened instanceof Error) return <Dialog title="Can't import this file" action="OK" onSubmit={onClose} onClose={onClose}><p>{opened.message}</p></Dialog>;
  if (!incoming) return (
    <Dialog key="unlock" title="Unlock this file" action="Unlock" disabled={!pass} onClose={onClose}
      onSubmit={async () => { if (opened.encrypted) setIncoming(await opened.unlock(pass)); }}>
      <Field label="Passphrase"><input type="password" autoComplete="off" data-first value={pass} onChange={e => setPass(e.target.value)} /></Field>
    </Dialog>);

  const { added, changed, same } = planImport(store.get().cases, incoming);
  const finish = (cases: Case[]) => {
    void store.put(...cases);
    onDone(cases.length ? `Imported ${plural(cases.length)}.` : 'Nothing was imported.');
    onClose();
  };
  const nothing = !added.length && !changed.length;
  return (
    <Dialog key="confirm" title={`Import ${plural(incoming.length)}`} danger={changed.length > 0} action={nothing ? 'OK' : changed.length ? `Import and replace ${changed.length}` : 'Import'}
      onSubmit={() => finish([...added, ...changed])} onClose={onClose}
      extra={changed.length > 0 && added.length > 0 && <button type="button" onClick={() => finish(added)}>Add new only</button>}>
      {nothing && <p>{incoming.length ? 'Every case in this file is already here, unchanged.' : 'This file has no cases.'}</p>}
      {added.length > 0 && <p>{plural(added.length)} will be added.</p>}
      {changed.length > 0 && <>
        <p><strong>{plural(changed.length)} already here {changed.length === 1 ? 'is' : 'are'} different in this file.</strong> Replacing overwrites the version in this browser, which can't be undone:</p>
        <ul>{changed.map(c => <li key={c.id}>{caseName(store.get().cases.find(x => x.id === c.id) ?? c)}</li>)}</ul>
      </>}
      {same.length > 0 && !nothing && <p className="muted">{plural(same.length)} already here, unchanged.</p>}
    </Dialog>
  );
}
export const plural = (n: number) => `${n} case${n === 1 ? '' : 's'}`;
