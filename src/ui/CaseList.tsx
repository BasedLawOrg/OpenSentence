import { useRef, useState } from 'react';
import { CALCRIM_META } from '../data/calcrim';
import { OPENPC_META } from '../data/openpc';
import type { Case } from '../engine/types';
import { caseName, searchCases } from '../store/cases';
import { CaseDialog, DeleteDialog, ExportDialog, ImportDialog } from './CaseDialogs';

type Open = { kind: 'add' } | { kind: 'edit' | 'delete'; target: Case } | { kind: 'export' } | { kind: 'import'; text: string } | null;

export function CaseList({ cases, persistent }: { cases: Case[]; persistent: boolean }) {
  const [query, setQuery] = useState(''), [open, setOpen] = useState<Open>(null), [message, setMessage] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const shown = searchCases(cases, query), close = () => setOpen(null);
  const show = (o: Open) => { setMessage(''); setOpen(o); };

  return (
    <main className="page">
      <div className="bar">
        <h1>OpenSentence</h1>
        <input className="search" type="search" aria-label="Search by name or case number" placeholder="Search name or case number" value={query} onChange={e => setQuery(e.target.value)} />
        <button className="primary" onClick={() => show({ kind: 'add' })}>Add case</button>
      </div>

      {/* When storage is blocked, App shows a stronger banner instead. */}
      {persistent && (
        <div className="banner" role="note">
          <strong>Clearing your browser data deletes your cases.</strong> They are saved only in this browser, on this computer. Export them regularly to keep a backup.
        </div>)}

      <div className="table-wrap">
        {shown.length ? (
          <table>
            <thead><tr><th>Last</th><th>First</th><th>Middle</th><th>Case #</th><th>Created</th><th>Status</th><th className="actions">Actions</th></tr></thead>
            <tbody>{shown.map(c => (
              <tr key={c.id}>
                <td>{c.last || '—'}</td><td>{c.first}</td><td>{c.middle}</td><td>{c.caseNo}</td>
                <td>{new Date(c.createdAt).toLocaleDateString()}</td><td>{c.status}</td>
                <td className="actions">
                  <button className="link" aria-label={`View ${caseName(c)}`} onClick={() => { location.hash = `#/case/${c.id}`; }}>View</button>
                  <button className="link" aria-label={`Edit ${caseName(c)}`} onClick={() => show({ kind: 'edit', target: c })}>Edit</button>
                  <button className="link danger" aria-label={`Delete ${caseName(c)}`} onClick={() => show({ kind: 'delete', target: c })}>Delete</button>
                </td>
              </tr>))}</tbody>
          </table>
        ) : <p className="empty muted">{cases.length ? `No case matches "${query}".` : 'No cases yet. Add one, or import an export file.'}</p>}
      </div>

      <footer>
        <button disabled={!cases.length} onClick={() => show({ kind: 'export' })}>Export</button>
        <button onClick={() => file.current!.click()}>Import</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Import file" onChange={async e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) show({ kind: 'import', text: await f.text() });
        }} />
      </footer>
      <p role="status" className="small">{message}</p>
      <p className="muted small">Estimates only. Verify against current law. Open P.C. data of {OPENPC_META.generated}. {CALCRIM_META.credit}</p>

      {open?.kind === 'add' && <CaseDialog onClose={close} />}
      {open?.kind === 'edit' && <CaseDialog existing={open.target} onClose={close} />}
      {open?.kind === 'delete' && <DeleteDialog target={open.target} onClose={close} />}
      {open?.kind === 'export' && <ExportDialog cases={cases} onClose={close} onDone={setMessage} />}
      {open?.kind === 'import' && <ImportDialog text={open.text} onClose={close} onDone={m => { setMessage(m); setQuery(''); }} />}
    </main>
  );
}
