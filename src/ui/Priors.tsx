import type { Prior, Scenario } from '../engine/types';
import { addPrior, patchPrior } from '../store/edit';
import { Check } from './controls';
import { Icon } from './icons';

type Edit = (next: Scenario, undo?: string) => void;
export function Priors({ s, edit }: { s: Scenario; edit: Edit }) {
  return (
    <div className="drawer" id="priors">
      <div className="bar"><h3>Priors</h3><button onClick={() => edit(addPrior(s))}><Icon name="plus" />Add prior</button></div>
      {!s.priors.length && <p className="muted small">No priors. Add each prior conviction, whether or not it is a strike.</p>}
      {s.priors.length > 0 && <p className="muted small">To lower the strike count, untick Strike or remove the prior.</p>}
      {s.priors.map(p => {
        const set = (patch: Partial<Prior>) => edit(patchPrior(s, p.id, patch));
        return (
          <fieldset key={p.id}>
            <legend>{p.section || 'Prior'}</legend>
            <div className="row">
              <label className="field"><span>Offense</span><input value={p.section} placeholder="PC 211" onChange={e => set({ section: e.target.value })} /></label>
              <label className="field"><span>Conviction date</span><input type="date" value={p.date ?? ''} onChange={e => set({ date: e.target.value || undefined })} /></label>
              <label className="field" title="Priors with the same entry were brought and tried together, so they add only one PC 667(a) term.">
                <span>Case, same if tried together</span><input value={p.proceedingGroup} onChange={e => set({ proceedingGroup: e.target.value })} /></label>
              <button className="icon-button" title="Remove prior" aria-label={`Remove ${p.section}`} onClick={() => edit({ ...s, priors: s.priors.filter(x => x.id !== p.id) }, `Removed prior ${p.section}.`)}><Icon name="trash" /></button>
            </div>
            <div className="checks">
              {/* A strike is by definition serious or violent, and a super-strike is a strike. */}
              <Check checked={p.isStrike} onChange={on => set({ isStrike: on, ...(on ? { isSeriousOrViolent: true } : { isSuperStrike: false }) })}>Strike</Check>
              <Check checked={p.isSeriousOrViolent} onChange={on => set({ isSeriousOrViolent: on })}>Serious or violent</Check>
              <Check checked={p.isSuperStrike} title="PC 667(e)(2)(C)(iv)" onChange={on => set({ isSuperStrike: on, ...(on ? { isStrike: true, isSeriousOrViolent: true } : {}) })}>Super-strike</Check>
              <Check checked={p.juvenile} onChange={on => set({ juvenile: on })}>Juvenile adjudication</Check>
              <Check checked={p.allege667a} onChange={on => set({ allege667a: on })}>PC 667(a): 5 years</Check>
              <Check checked={p.allege6675a} onChange={on => set({ allege6675a: on })}>PC 667.5(a): 3 years</Check>
              <Check checked={p.allege6675b} title="Only for a prior term for a sexually violent offense" onChange={on => set({ allege6675b: on })}>PC 667.5(b): 1 year</Check>
              <Check checked={p.notEstablishedFor1170h} title="Tick only if the prior was not pleaded or proved for this purpose" onChange={on => set({ notEstablishedFor1170h: on })}>Not established for PC 1170(h)</Check>
            </div>
          </fieldset>);
      })}
    </div>
  );
}
