import { useMemo, useState } from 'react';
import { calculate } from '../engine/calculate';
import type { Case, Scenario } from '../engine/types';
import { caseName, newScenario } from '../store/cases';
import { activeScenario, addScenario, cloneScenario, putScenario, removeScenario } from '../store/edit';
import { store } from '../store/store';
import { Charges, Warnings } from './Charges';
import { Dialog, Field } from './Dialog';
import { Summary } from './Summary';
import { Tools } from './Tools';

type Ask = 'new' | 'clone' | 'rename' | 'delete' | null;

export function Workspace({ c }: { c: Case }) {
  const s = activeScenario(c), result = useMemo(() => calculate(s), [s]);
  const [undo, setUndo] = useState<{ text: string; before: Scenario } | null>(null), [ask, setAsk] = useState<Ask>(null);
  const save = (next: Case) => void store.put(next);
  /** Every change saves and recalculates at once. A removal can be undone until the next change. */
  const edit = (next: Scenario, removed?: string) => { setUndo(removed ? { text: removed, before: s } : null); save(putScenario(c, next)); };
  const go = (next: Case) => { setUndo(null); save(next); };
  // The CDCR projection arrives with the release section in Phase 4.
  const general = result.warnings.filter(w => !w.countId && w.code !== 'cdcr-unverified');

  return (
    <main className="page wide">
      <div className="bar">
        <button onClick={() => { location.hash = ''; }}>‹ Cases</button>
        <h1>{caseName(c)} <span className="muted small">{[c.caseNo, c.status].filter(Boolean).join(' · ')}</span></h1>
        <label className="scenario"><span>Scenario</span>
          <select value={s.id} onChange={e => go({ ...c, activeScenarioId: e.target.value })}>{c.scenarios.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <button onClick={() => setAsk('clone')}>Clone</button>
        <button onClick={() => setAsk('new')}>New</button>
        <button onClick={() => setAsk('rename')}>Rename</button>
        <button className="danger" disabled={c.scenarios.length < 2} title={c.scenarios.length < 2 ? 'A case needs at least one scenario' : undefined} onClick={() => setAsk('delete')}>Delete</button>
      </div>
      <div className="workspace">
        {/* Keyed so open panels don't carry over to another scenario. */}
        <div key={s.id}>
          <p className="undo" role="status">{undo && <>{undo.text} <button className="link" onClick={() => edit(undo.before)}>Undo</button></>}</p>
          <details open className="section"><summary><h2>Charges</h2></summary><Charges s={s} result={result} edit={edit} /></details>
          {(general.length > 0 || result.banner1385) && (
            <div className="banner">
              {general.length > 0 && <Warnings list={general} />}
              {result.banner1385 && <p><b>PC 1385(c):</b> {result.banner1385}</p>}
            </div>)}
          <details open className="section"><summary><h2>Tools &amp; Settings</h2></summary><Tools s={s} result={result} edit={edit} /></details>
        </div>
        <Summary result={result} />
      </div>
      {ask === 'delete' && (
        <Dialog title="Delete this scenario?" action="Delete scenario" danger onClose={() => setAsk(null)} onSubmit={() => { go(removeScenario(c, s.id)); setAsk(null); }}>
          <p>"{s.name}" and its {s.counts.length} {s.counts.length === 1 ? 'charge' : 'charges'} will be deleted. This can't be undone.</p>
        </Dialog>)}
      {ask && ask !== 'delete' && <NameDialog ask={ask} c={c} s={s} onClose={() => setAsk(null)} onSave={go} />}
    </main>
  );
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
