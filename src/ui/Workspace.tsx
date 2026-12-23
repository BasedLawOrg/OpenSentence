import { useEffect, useMemo, useRef, useState } from 'react';
import { calculate } from '../engine/calculate';
import type { Case, Scenario } from '../engine/types';
import { caseName, newScenario } from '../store/cases';
import { activeScenario, addScenario, cloneScenario, putScenario, removeScenario } from '../store/edit';
import { store } from '../store/store';
import { Report } from '../print/Report';
import { ReportDialog } from '../print/ReportDialog';
import type { ReportOptions } from '../print/sections';
import { Charges, Warnings } from './Charges';
import { Custody } from './Custody';
import { Dialog, Field } from './Dialog';
import { Factors } from './Factors';
import { Flags } from './Flags';
import { Icon } from './icons';
import { JuryInstructions } from './JuryInstructions';
import { Reader, type View } from './Reader';
import { ReleaseDate } from './Release';
import { Summary } from './Summary';
import { Tools } from './Tools';
import { totalText } from './why';

const CUSTODY = ['custody-dates', 'custody-overlap', 'custody-after', 'rate-override'], RELEASE = ['cdcr-unverified', 'life-no-release'];
type Ask = 'report' | 'new' | 'clone' | 'rename' | 'delete' | null;

export function Workspace({ c }: { c: Case }) {
  const s = activeScenario(c), result = useMemo(() => calculate(s), [s]);
  // Every scenario's total sits on its tab, so offers can be compared without switching.
  const totals = useMemo(() => new Map(c.scenarios.map(x => [x.id, totalText(calculate(x))])), [c.scenarios]);
  const [undo, setUndo] = useState<{ text: string; before: Scenario } | null>(null), [ask, setAsk] = useState<Ask>(null);
  const save = (next: Case) => void store.put(next);
  /** Every change saves and recalculates at once. A removal can be undone until the next change. */
  const edit = (next: Scenario, removed?: string) => { setUndo(removed ? { text: removed, before: s } : null); save(putScenario(c, next)); };
  // The button that was pressed goes away with the row, so focus moves to the notice, just before Undo.
  const notice = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (undo) notice.current?.focus({ preventScroll: true }); }, [undo]);
  const endUndo = (f: () => void) => { notice.current?.focus({ preventScroll: true }); f(); };
  const go = (next: Case) => { setUndo(null); save(next); };
  const [report, setReport] = useState<ReportOptions | null>(null), scroll = useRef(0), opener = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<View | null>(null);
  // A warning that belongs to a lower section shows there; the rest go under the charges.
  const inSection = (codes: string[]) => result.warnings.filter(w => codes.includes(w.code));
  const general = result.warnings.filter(w => !w.countId && !CUSTODY.includes(w.code) && !RELEASE.includes(w.code));

  return (<>
    {report && <Report c={c} options={report} onClose={() => { setReport(null); requestAnimationFrame(() => { scrollTo(0, scroll.current); opener.current?.focus({ preventScroll: true }); }); }} />}
    {/* Hidden, not removed, so open sections are as you left them. */}
    <main className="page wide" hidden={!!report}>
      <header className="top">
        <a className="back" href="#"><Icon name="left" />Cases</a>
        <h1 tabIndex={-1}>{caseName(c)}</h1>
        <span className="muted">{[c.caseNo, c.status].filter(Boolean).join(' · ')}</span>
        <button ref={opener} className="primary report-button" onClick={() => setAsk('report')}>Create reports</button>
      </header>
      <div className="scenarios">
        <div className="tabs" role="group" aria-label="Scenarios">{c.scenarios.map(x => (
          <button key={x.id} aria-pressed={x.id === s.id} onClick={() => go({ ...c, activeScenarioId: x.id })}><span>{x.name}</span><small>{totals.get(x.id)}</small></button>))}</div>
        <div className="scenario-acts">
          <button className="quiet" onClick={() => setAsk('clone')}>Clone</button>
          <button className="quiet" onClick={() => setAsk('new')}>New</button>
          <button className="quiet" onClick={() => setAsk('rename')}>Rename</button>
          <button className="quiet" disabled={c.scenarios.length < 2} title={c.scenarios.length < 2 ? 'A case needs at least one scenario' : undefined} onClick={() => setAsk('delete')}>Delete</button>
        </div>
      </div>
      <div className="workspace">
        {/* Keyed so open panels don't carry over to another scenario. */}
        <div key={s.id} className="sheet">
          <p className="undo" role="status" ref={notice} tabIndex={-1}>{undo && <>{undo.text} <button className="link" onClick={() => endUndo(() => edit(undo.before))}>Undo</button><button className="link" onClick={() => endUndo(() => setUndo(null))}>Dismiss</button></>}</p>
          <details open className="section"><summary><h2>Charges</h2><Icon name="down" /></summary><Charges s={s} result={result} edit={edit} show={setView} /></details>
          {(general.length > 0 || result.banner1385) && (
            <div className="banner">
              {general.length > 0 && <Warnings list={general} />}
              {result.banner1385 && <p><b>PC 1385(c):</b> {result.banner1385}</p>}
            </div>)}
          <details open className="section"><summary><h2>Tools &amp; Settings</h2><Icon name="down" /></summary><Tools s={s} result={result} edit={edit} /></details>
          <details open className="section"><summary><h2>Aggravation &amp; Mitigation</h2><Icon name="down" /></summary><Factors s={s} result={result} edit={edit} show={setView} /></details>
          <details open className="section"><summary><h2>Custody Credits</h2><Icon name="down" /></summary><Custody s={s} result={result} warnings={inSection(CUSTODY)} edit={edit} /></details>
          <details open className="section"><summary><h2>Release Date</h2><Icon name="down" /></summary><ReleaseDate s={s} result={result} warnings={inSection(RELEASE)} edit={edit} /></details>
          <details open className="section"><summary><h2>Flags</h2><Icon name="down" /></summary><Flags result={result} /></details>
          <details open className="section"><summary><h2>Jury Instructions</h2><Icon name="down" /></summary><JuryInstructions s={s} edit={edit} show={setView} /></details>
        </div>
        <Summary result={result} />
      </div>
      {view && <Reader view={view} s={s} edit={edit} show={setView} onClose={() => setView(null)} />}
      {ask === 'delete' && (
        <Dialog title="Delete this scenario?" action="Delete scenario" danger onClose={() => setAsk(null)} onSubmit={() => { go(removeScenario(c, s.id)); setAsk(null); }}>
          <p>"{s.name}" and its {s.counts.length} {s.counts.length === 1 ? 'charge' : 'charges'} will be deleted. This can't be undone.</p>
        </Dialog>)}
      {ask === 'report' && <ReportDialog c={c} onClose={() => setAsk(null)} onCreate={o => { scroll.current = scrollY; setAsk(null); setReport(o); }} />}
      {ask && ask !== 'delete' && ask !== 'report' && <NameDialog ask={ask} c={c} s={s} onClose={() => setAsk(null)} onSave={go} />}
    </main>
  </>);
}

function NameDialog({ ask, c, s, onClose, onSave }: { ask: 'new' | 'clone' | 'rename'; c: Case; s: Scenario; onClose: () => void; onSave: (c: Case) => void }) {
  const [name, setName] = useState(ask === 'rename' ? s.name : ask === 'clone' ? `${s.name} (copy)` : `Scenario ${c.scenarios.length + 1}`);
  const title = { new: 'New scenario', clone: `Clone "${s.name}"`, rename: 'Rename scenario' }[ask], n = name.trim();
  return (
    <Dialog title={title} action={ask === 'rename' ? 'Rename' : 'Create'} disabled={!n} onClose={onClose}
      onSubmit={() => { onSave(ask === 'rename' ? putScenario(c, { ...s, name: n }) : addScenario(c, ask === 'clone' ? cloneScenario(s, n) : newScenario(n))); onClose(); }}>
      <Field label="Name"><input data-first value={name} onFocus={e => e.target.select()} onChange={e => setName(e.target.value)} /></Field>
    </Dialog>
  );
}
