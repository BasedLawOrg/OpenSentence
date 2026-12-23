import type { Result } from '../engine/calculate';
import type { Count, Scenario } from '../engine/types';
import { offenseById, type Offense } from '../data/openpc';
import { attemptModes, execute654, patchCount, patchPrior, setRomero } from '../store/edit';
import { Check, Pick } from './controls';

export const ATTEMPT: Record<Count['attempt'], string> = {
  none: 'Completed', half: 'Attempt: half the term', murder_unpremeditated: 'Attempted murder: 5, 7 or 9 years', murder_premeditated: 'Attempted murder, premeditated: life',
  life_offense: 'Attempt of a life offense: 5, 7 or 9 years', builtin: 'Attempt is in the statute',
};
const GROUPS = ['A', 'B', 'C', 'D', 'E'];
/** Robbery's second-degree attempt isn't halved (PC 213(b)), so its label names no fraction. */
const attemptName = (o: Offense, m: Count['attempt']) => (m === 'half' && o.code === 'PC' && o.base === '211' ? 'Attempt' : ATTEMPT[m]);

/** Scenario switches for what-ifs (plan section 1, "Tools & Settings"). */
export function Tools({ s, result, edit }: { s: Scenario; result: Result; edit: (next: Scenario) => void }) {
  const strikes = s.priors.filter(p => p.isStrike), five = s.priors.filter(p => p.allege667a);
  const set = (c: Count, patch: Partial<Count>) => edit(patchCount(s, c.id, patch));
  const groups = GROUPS.filter(g => s.counts.some(c => c.group654 === g));
  const third = s.counts.filter(c => { const r = result.counts.find(x => x.id === c.id)!; return r.felony && r.strikes >= 2 && !r.classification.serious.length && !r.classification.violent.length; });
  const name = (c: Count) => { const o = offenseById.get(c.offenseId)!; return `${c.n}. ${c.attempt === 'none' || c.attempt === 'builtin' ? '' : '664/'}${o.section}`; };
  return (
    <>
      {s.counts.length ? (
        <ul className="card tools">{s.counts.map(c => {
          const o = offenseById.get(c.offenseId)!, modes = [...new Set([...attemptModes(o), c.attempt])];
          return (
            <li key={c.id}>
              <b>{name(c)}</b>
              <div className="tool"><span>Reduce under PC 17(b)</span>{o.wobbler && o.severity === 'F' ? <Check name={`Misdemeanor, count ${c.n}`} checked={c.reduced17b} onChange={on => set(c, { reduced17b: on })}>Misdemeanor</Check> : <span className="muted fixed">Not a felony wobbler</span>}</div>
              <div className="tool"><span>Completed or attempt</span>{modes.length > 1 ? <Pick hidden label={`Attempt mode, count ${c.n}`} value={c.attempt} options={modes.map(m => [m, attemptName(o, m)] as const)} onChange={v => v && set(c, { attempt: v })} /> : <span className="muted fixed">{attemptName(o, c.attempt)}</span>}</div>
              <div className="tool"><span>PC 654 group</span><Pick hidden label={`PC 654 group, count ${c.n}`} value={c.group654 ?? ''} options={[['', 'None'], ...GROUPS.map(g => [g, `Group ${g}`] as const)]} onChange={v => set(c, { group654: v || undefined })} /></div>
            </li>);
        })}</ul>
      ) : <p className="muted small">Add a charge to use these switches.</p>}

      {groups.map(g => {
        const members = s.counts.filter(c => c.group654 === g), live = members.filter(c => c.mode !== 'STAYED_654');
        return (
          <fieldset key={g}><legend>PC 654 group {g}: execute one count, stay the rest</legend>
            <div className="checks">{members.map(c => (
              <label key={c.id} className="check inline"><input type="radio" name={`g654-${s.id}-${g}`} checked={live.length === 1 && live[0] === c} onChange={() => edit(execute654(s, g, c.id))} /><span>{name(c)}</span></label>))}</div>
          </fieldset>);
      })}

      {s.counts.length > 0 && strikes.length > 0 && (
        <fieldset><legend>Romero: dismiss a strike, count by count</legend>
          {strikes.map(p => (
            <div key={p.id} className="checks" role="group" aria-label={`Dismiss ${p.section}`}><b>{p.section}</b>
              <Check checked={s.counts.every(c => p.romeroCountIds.includes(c.id))} onChange={on => edit(setRomero(s, p.id, s.counts.map(c => c.id), on))}>All counts</Check>
              {s.counts.map(c => <Check key={c.id} checked={p.romeroCountIds.includes(c.id)} onChange={on => edit(setRomero(s, p.id, [c.id], on))}>{name(c)}</Check>)}
            </div>))}
        </fieldset>)}

      {five.length > 0 && (
        <fieldset><legend>SB 1393: dismiss a five-year prior</legend>
          <div className="checks">{five.map(p => <Check key={p.id} checked={p.sb1393Dismissed} onChange={on => edit(patchPrior(s, p.id, { sb1393Dismissed: on }))}>{p.section}</Check>)}</div>
        </fieldset>)}

      {third.length > 0 && (
        <fieldset><legend>Prop 36 (2012) exceptions that bring a third-strike term</legend>
          {third.map(c => {
            const x = c.prop36Exceptions, put = (patch: Count['prop36Exceptions']) => set(c, { prop36Exceptions: { ...x, ...patch } });
            return (
              <div key={c.id} className="checks" role="group" aria-label={name(c)}><b>{name(c)}</b>
                <Check checked={!!x.drugQty} title="PC 1170.12(c)(2)(C)(i)" onChange={on => put({ drugQty: on })}>Drug quantity</Check>
                <Check checked={!!x.sexOffense} title="PC 1170.12(c)(2)(C)(ii)" onChange={on => put({ sexOffense: on })}>Sex offense</Check>
                <Check checked={!!x.armedOrGbiIntent} title="PC 1170.12(c)(2)(C)(iii)" onChange={on => put({ armedOrGbiIntent: on })}>Used or armed with a firearm or deadly weapon, or intended GBI</Check>
              </div>);
          })}
        </fieldset>)}

      <fieldset><legend>Facts that bar county jail under PC 1170(h)</legend>
        <div className="checks">
          <Check checked={s.priorPc290} onChange={on => edit({ ...s, priorPc290: on })}>Already required to register under PC 290</Check>
          <Check checked={!!s.finding186_11} onChange={on => edit({ ...s, finding186_11: on || undefined })}>PC 186.11 white-collar finding</Check>
        </div>
      </fieldset>
    </>
  );
}
