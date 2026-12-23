import { AGGRAVATING, BARE_PRIOR, LOW_TERM, MIT_1385C, MITIGATING, type Factor } from '../data/factors';
import { offenseById } from '../data/openpc';
import type { Result } from '../engine/calculate';
import { ageOn } from '../engine/terms';
import type { ProofBasis, Scenario } from '../engine/types';
import { patchCount, setFactorProof, toggleFactor, type FactorList } from '../store/edit';
import { Check, DateField, Pick, PROOF } from './controls';
import { Icon } from './icons';
import type { Show } from './Reader';

/** Checklists (plan section 6.4). They record the attorney's points; only a count's own settings change its term. */
export function Factors({ s, result, edit, show }: { s: Scenario; result: Result; edit: (next: Scenario) => void; show: Show }) {
  const group = (list: FactorList, title: string, cite: string, rows: Factor[], extra?: React.ReactNode) => {
    const on = s.factors[list];
    return (
      <details className="card group">
        <summary><h3>{title}</h3><span className="muted small">{cite}</span><span className={on.length ? 'tag on' : 'tag'}>{on.length ? `${on.length} selected` : 'None selected'}</span><Icon name="down" /></summary>
        <ul>{rows.map(f => {
          const ticked = on.includes(f.id), proof = s.factors.proof?.[f.id] ?? 'none';
          return (
            <li key={f.id}>
              <Check checked={ticked} onChange={v => edit(toggleFactor(s, list, f.id, v))}>{f.text} <cite>{f.cite}</cite></Check>
              {f.calcrim && <button className="link" onClick={() => show({ num: f.calcrim! })}>CALCRIM {f.calcrim}</button>}
              {list === 'aggravating' && ticked && (
                <div className="proof">
                  <Pick<ProofBasis> label="How it was proved" name={`How it was proved: ${f.text}`} value={proof} options={PROOF} onChange={v => edit(setFactorProof(s, f.id, v || 'none'))} />
                  {proof === 'certified_record_fact_of_conviction' && f.id !== BARE_PRIOR && <p className="caution small">A certified record proves only that a prior conviction exists, not this factor. <cite>People v. Wiley (2025) 17 Cal.5th 1069</cite></p>}
                </div>)}
            </li>);
        })}</ul>
        {extra}
      </details>);
  };
  const felonies = s.counts.filter(c => result.counts.find(r => r.id === c.id)!.felony);
  return (
    <div className="groups">
      {group('aggravating', 'Aggravating', 'CRC 4.421', AGGRAVATING, s.factors.aggravating.length > 0 &&
        <p className="muted small">These entries are your record. To use an upper term, set how its facts were proved under that count's Details.</p>)}
      {group('mitigating', 'Mitigating', 'CRC 4.423', MITIGATING)}
      {group('lowTerm', 'Low-term factors', 'PC 1170(b)(6)', LOW_TERM, (
        <div className="contributed">
          <DateField label="Defendant's date of birth" value={s.dob} onChange={dob => edit({ ...s, dob })} />
          {felonies.length > 0 && <p className="muted small">Tick a count if a factor contributed to it. The low term is then presumptive.</p>}
          {felonies.map(c => {
            const age = ageOn(s.dob, c.offenseDate);
            return (
              <div key={c.id} className="row">
                <DateField label={`Count ${c.n}, offense date`} value={c.offenseDate} onChange={offenseDate => edit(patchCount(s, c.id, { offenseDate }))} />
                <Check checked={c.lowTermFactors} onChange={v => edit(patchCount(s, c.id, { lowTermFactors: v }))}>Contributed to count {c.n}, {offenseById.get(c.offenseId)!.section}
                  {age !== null && age >= 0 && <span className={age < 26 ? 'caution' : 'muted'}>. Age {age} at the offense{age < 26 ? ': consider the youth factor' : ''}</span>}</Check>
              </div>);
          })}
        </div>))}
      {group('mit1385c', 'Circumstances for dismissing an enhancement', 'PC 1385(c)(2)', MIT_1385C)}
      <label className="field"><span>Notes on aggravation and mitigation</span>
        <textarea rows={3} value={s.factors.notes} onChange={e => edit({ ...s, factors: { ...s.factors, notes: e.target.value } })} /></label>
    </div>
  );
}
