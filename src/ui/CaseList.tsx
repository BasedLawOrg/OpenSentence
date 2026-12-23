import { useRef, useState } from 'react';
import { version } from '../../package.json';
import { CALCRIM_META } from '../data/calcrim';
import { OPENPC_META } from '../data/openpc';
import type { Case } from '../engine/types';
import { caseName, searchCases } from '../store/cases';
import { Icon } from './icons';
import { CaseDialog, DeleteDialog, ExportDialog, ImportDialog } from './CaseDialogs';

const COLUMNS = [['last', 'Last'], ['first', 'First'], ['middle', 'Middle'], ['caseNo', 'Case number'], ['createdAt', 'Created'], ['status', 'Status']] as const;
type Column = (typeof COLUMNS)[number][0];
type Open = { kind: 'add' } | { kind: 'edit' | 'delete'; target: Case } | { kind: 'export' } | { kind: 'import'; text: string } | null;

export function CaseList({ cases, persistent }: { cases: Case[]; persistent: boolean }) {
  const [query, setQuery] = useState(''), [open, setOpen] = useState<Open>(null), [message, setMessage] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const [sort, setSort] = useState<{ by: Column; down: boolean }>({ by: 'last', down: false });
  // Array sort is stable, so ties keep the name order from the search.
  const shown = searchCases(cases, query).sort((a, b) => (sort.down ? -1 : 1) * (a[sort.by] ?? '').localeCompare(b[sort.by] ?? '', undefined, { numeric: true })), close = () => setOpen(null);
  const show = (o: Open) => { setMessage(''); setOpen(o); };

  return (
    <main className="page">
      <header className="top"><span className="wordmark">OpenSentence</span></header>
      <div className="bar cases-bar">
        <h1 tabIndex={-1}>Cases</h1>
        <div className="combo"><Icon name="search" /><input type="search" aria-label="Search by name or case number" placeholder="Search name or case number" value={query} onChange={e => setQuery(e.target.value)} /></div>
        <button className="primary" onClick={() => show({ kind: 'add' })}><Icon name="plus" />Add case</button>
      </div>

      {/* When storage is blocked, App shows a stronger banner instead. */}
      {persistent && (
        <div className="banner" role="note">
          <strong>Clearing your browser data deletes your cases.</strong> They are saved only in this browser, on this computer. Export them regularly to keep a backup.
        </div>)}

      {shown.length ? (
        <div className="card cases"><table>
          <thead><tr>{COLUMNS.map(([k, label]) => (
            <th key={k} className={k} aria-sort={sort.by === k ? (sort.down ? 'descending' : 'ascending') : undefined}>
              <button className={sort.by === k ? `sort on${sort.down ? '' : ' up'}` : 'sort'} onClick={() => setSort({ by: k, down: sort.by === k && !sort.down })}>{label}<Icon name="down" /></button></th>))}
            <th><span className="sr">Actions</span></th></tr></thead>
          <tbody>{shown.map(c => (
            <tr key={c.id} onClick={e => { if (!(e.target as Element).closest('a, button')) location.hash = `#/case/${c.id}`; }}>
              <td className="last"><a href={`#/case/${c.id}`} aria-label={`View ${caseName(c)}`}>{c.last || '—'}</a></td><td className="first">{c.first}</td><td className="middle">{c.middle}</td><td className="caseNo">{c.caseNo}</td>
              <td className="createdAt">{new Date(c.createdAt).toLocaleDateString()}</td><td className="status">{c.status}</td>
              <td className="actions">
                <button className="quiet" aria-label={`View ${caseName(c)}`} onClick={() => { location.hash = `#/case/${c.id}`; }}>View</button>
                <button className="quiet" aria-label={`Edit ${caseName(c)}`} onClick={() => show({ kind: 'edit', target: c })}>Edit</button>
                <button className="icon-button" title="Delete case" aria-label={`Delete ${caseName(c)}`} onClick={() => show({ kind: 'delete', target: c })}><Icon name="trash" /></button>
              </td>
            </tr>))}</tbody>
        </table></div>
      ) : <div className="card empty">{cases.length ? <h2>No case matches "{query}"</h2> : <><h2>No cases yet</h2><p>Add a case, or import an export file.</p></>}</div>}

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
      <p className="muted small">Estimates only. Verify against current law. Open P.C. data of {OPENPC_META.generated}, © Open P.C. contributors, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. {CALCRIM_META.credit} OpenSentence {version}.</p>

      {open?.kind === 'add' && <CaseDialog onClose={close} />}
      {open?.kind === 'edit' && <CaseDialog existing={open.target} onClose={close} />}
      {open?.kind === 'delete' && <DeleteDialog target={open.target} onClose={close} />}
      {open?.kind === 'export' && <ExportDialog cases={cases} onClose={close} onDone={setMessage} />}
      {open?.kind === 'import' && <ImportDialog text={open.text} onClose={close} onDone={m => { setMessage(m); setQuery(''); }} />}
    </main>
  );
}
