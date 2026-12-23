import { useMemo } from 'react';
import { instructionByNum, searchInstructions, suggestFor, type InstructionHit } from '../data/calcrim';
import { offenseById } from '../data/openpc';
import { instructionsForCount, scenarioInstructions } from '../engine/instructions';
import type { Scenario } from '../engine/types';
import { patchCount, removeInstruction } from '../store/edit';
import { Combo } from './controls';
import { Icon } from './icons';
import type { Show } from './Reader';
import { chargeName } from './why';

/** The instruction list (plan section 6.7): suggestions for each count, the attorney's edits, and case-wide extras. */
export function JuryInstructions({ s, edit, show }: { s: Scenario; edit: (next: Scenario, removed?: string) => void; show: Show }) {
  const groups = useMemo(() => s.counts.map(c => ({ c, o: offenseById.get(c.offenseId)!, nums: instructionsForCount(c) })), [s.counts]);
  const row = (num: string, where: string, onRemove?: () => void) => (
    <li key={num}>
      <button className="link" onClick={() => show({ num })}><b>{num}</b> <span>{instructionByNum.get(num)!.title}</span></button>
      {onRemove && <button className="icon-button" title="Remove instruction" aria-label={`Remove CALCRIM ${num} from ${where}`} onClick={onRemove}><Icon name="trash" /></button>}
    </li>);
  const whole = scenarioInstructions(s);
  return (
    <>
      <Combo<InstructionHit> label="Search jury instructions" placeholder="Search by number, title or text: 1600, burglary, reasonable doubt" search={q => searchInstructions(q)} itemKey={h => h.i.num} onAdd={h => show({ num: h.i.num })}
        render={h => <><b>{h.i.num}</b> <span>{h.i.title}</span>{h.snippet && <span className="via">{h.snippet}</span>}</>} empty={q => `No instruction matches "${q}".`} />
      {s.counts.length + whole.length > 0 ? (
        <div className="card instructions">
          {groups.map(({ c, o, nums }) => (
            <section key={c.id} aria-label={`Instructions for count ${c.n}`}>
              <h3>Count {c.n}: {chargeName(c)}</h3>
              <ul>{nums.map(n => row(n, `count ${c.n}`, () => edit(removeInstruction(s, c.id, n), `Removed CALCRIM ${n} from count ${c.n}.`)))}</ul>
              {!nums.length && <p className="muted small">No instruction on the list. Search above, open one, and add it to this count.</p>}
              {nums.length > 0 && suggestFor(o).tier === 'base' && <p className="muted small">No instruction cites this exact section. These are the closest matches.</p>}
              {c.calcrim.removed.length > 0 && <button className="link" onClick={() => edit(patchCount(s, c.id, { calcrim: { ...c.calcrim, removed: [] } }))}>Restore {c.calcrim.removed.length} removed</button>}
            </section>))}
          {whole.length > 0 && (
            <section aria-label="Instructions for the whole case">
              <h3>Whole case</h3>
              <ul>{whole.map(n => row(n, 'the whole case', s.instructions.extra.includes(n) ? () => edit(removeInstruction(s, null, n), `Removed CALCRIM ${n}.`) : undefined))}</ul>
            </section>)}
        </div>
      ) : <p className="muted small below">Add a charge to get its suggested instructions, or search all of them.</p>}
    </>
  );
}
