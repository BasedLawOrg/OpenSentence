import { useState } from 'react';
import type { Result } from '../engine/calculate';
import { Steps } from './controls';
import { Icon } from './icons';
import { missingText, PLACE, summaryLines, totalParts, totalText } from './why';

/** Beside the charges on wide windows; docked along the bottom on narrower ones, where the breakdown opens on demand. */
export function Summary({ result }: { result: Result }) {
  const [open, setOpen] = useState(false);
  const parts = totalParts(result), missing = missingText(result);
  return (
    <aside className={open ? 'summary open' : 'summary'} aria-label="Sentence summary">
      <div className="sum-head">
        <div>
          <h2>Total sentence</h2>
          <p className="total" role="status">{totalText(result)}</p>
        </div>
        <button className="sum-toggle" aria-expanded={open} aria-controls="breakdown" onClick={() => setOpen(!open)}>Breakdown<Icon name="down" /></button>
      </div>
      {parts.length > 0 && <div className="parts" aria-hidden="true">{parts.map(p => <span key={p.id} className={`part ${p.id}`} style={{ flexGrow: p.days }} />)}</div>}
      {missing && <p className="error small" role="alert">{missing}</p>}
      <div className="sum-body" id="breakdown">
        <p className="muted small hint">Open any line to see why</p>
        {summaryLines(result).map(l => (
          <details key={l.id} className={`sum-line ${l.id}${l.strong ? ' strong' : ''}${['0', '—', '0 days'].includes(l.value) ? ' none' : ''}`}>
            <summary><span className={parts.some(p => p.id === l.id) ? `key ${l.id}` : 'key'} /><span>{l.label}<span className="sr">: why?</span></span><b>{l.id === 'confinement' ? PLACE[result.confinement.place] : l.value}</b><Icon name="down" /></summary>
            <Steps steps={l.steps} />
          </details>))}
        <p className="muted small">Estimate only. Verify against current law.</p>
      </div>
    </aside>
  );
}
