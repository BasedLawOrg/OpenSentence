import { useState } from 'react';
import type { Case } from '../engine/types';
import { activeScenario } from '../store/edit';
import { Check } from '../ui/controls';
import { Dialog } from '../ui/Dialog';
import { DEFAULT_SECTIONS, SECTIONS, type ReportOptions, type Section } from './sections';

/** Pick scenarios and sections (plan section 7). Bench notes and the CDCR projection are off unless ticked, even with "Select all". */
export function ReportDialog({ c, onCreate, onClose }: { c: Case; onCreate: (o: ReportOptions) => void; onClose: () => void }) {
  const [ids, setIds] = useState([activeScenario(c).id]), [sections, setSections] = useState<Section[]>(DEFAULT_SECTIONS);
  const [benchNotes, setBench] = useState(false), [cdcr, setCdcr] = useState(false), all = sections.length === SECTIONS.length;
  const flip = <T,>(list: T[], x: T, on: boolean) => (on ? [...list, x] : list.filter(y => y !== x));
  const pick = () => onCreate({ scenarioIds: c.scenarios.filter(s => ids.includes(s.id)).map(s => s.id), sections: SECTIONS.map(([k]) => k).filter(k => sections.includes(k)), benchNotes: benchNotes && sections.includes('instructions'), cdcr });
  return (
    <Dialog title="Create reports" action="Create report" disabled={!ids.length || (!sections.length && !cdcr)} onClose={onClose} onSubmit={pick}>
      {c.scenarios.length > 1 && (
        <div className="choices" role="group" aria-label="Scenarios"><h3>Scenarios</h3>
          {c.scenarios.map(s => <Check key={s.id} checked={ids.includes(s.id)} onChange={on => setIds(flip(ids, s.id, on))}>{s.name}</Check>)}</div>)}
      <div className="choices" role="group" aria-label="Sections"><h3>Sections</h3>
        <Check checked={all} onChange={on => setSections(on ? SECTIONS.map(([k]) => k) : [])}><b>Select all</b></Check>
        {SECTIONS.map(([k, label]) => <Check key={k} checked={sections.includes(k)} onChange={on => setSections(flip(sections, k, on))}>{label}</Check>)}</div>
      <div className="choices" role="group" aria-label="Extras"><h3>Extras</h3>
        {sections.includes('instructions') && <Check checked={benchNotes} onChange={setBench}>Bench notes and authority with each jury instruction</Check>}
        <Check checked={cdcr} onChange={setCdcr}>CDCR projection, on its own page</Check></div>
    </Dialog>
  );
}
