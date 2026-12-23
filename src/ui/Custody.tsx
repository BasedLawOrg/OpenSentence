import type { Result } from '../engine/calculate';
import { custodyEnd, periodDays, TIERS } from '../engine/credits';
import { DateMath } from '../engine/dates';
import type { CustodyPeriod, Scenario, Warning } from '../engine/types';
import { Warnings } from './Charges';
import { Check, DateField, Steps } from './controls';
import { Icon } from './icons';

/** Presentence credit (plan sections 5.10 and 6.5), laid out like Open P.C.'s custody tab. */
export function Custody({ s, result, warnings, edit }: { s: Scenario; result: Result; warnings: Warning[]; edit: (next: Scenario, removed?: string) => void }) {
  const c = s.custody, { credits } = result, end = custodyEnd(s, DateMath.today()), dated = !!DateMath.parse(s.sentencingDate);
  const put = (patch: Partial<Scenario['custody']>, removed?: string) => edit({ ...s, custody: { ...c, ...patch } }, removed);
  // An empty first row shows without being saved.
  const periods: CustodyPeriod[] = c.periods.length ? c.periods : [{ from: '' }], days = c.days.length ? c.days : [0];
  const setPeriod = (i: number, patch: Partial<CustodyPeriod>) => put({ periods: periods.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const auto = c.rateOverride === undefined;
  return (
    <div className="card pad">
      <div className="bar">
        <span className="seg" role="group" aria-label="How to enter custody">
          <button type="button" aria-pressed={c.mode === 'dates'} onClick={() => put({ mode: 'dates' })}>Dates</button>
          <button type="button" aria-pressed={c.mode === 'days'} onClick={() => put({ mode: 'days' })}>Day counts</button>
        </span>
        <span className="muted small">{c.mode === 'dates' ? 'The first and last day both count. Leave the end blank if still in custody: it counts through the sentencing date, or today if none is set.' : 'Enter the actual days in custody for each period.'}</span>
      </div>
      <ul className="periods">
        {c.mode === 'dates' ? periods.map((p, i) => {
          const n = periodDays(p, end);
          return (
            <li key={i}>
              <DateField label={`Period ${i + 1}: in`} value={p.from} onChange={v => setPeriod(i, { from: v ?? '' })} />
              <DateField label="Out" name={`Period ${i + 1}: out`} value={p.to} onChange={to => setPeriod(i, { to })} />
              <span className="fixed"><b>{n === null ? '—' : `${n.toLocaleString()} ${n === 1 ? 'day' : 'days'}`}</b>{n !== null && !p.to && <span className="muted small">{dated ? 'to sentencing' : 'to today'}</span>}</span>
              {c.periods.length > 0 && <button className="icon-button" title="Remove period" aria-label={`Remove period ${i + 1}`} onClick={() => put({ periods: c.periods.filter((_, j) => j !== i) }, `Removed custody period ${i + 1}.`)}><Icon name="trash" /></button>}
            </li>);
        }) : days.map((d, i) => (
          <li key={i}>
            <label className="field"><span>Period {i + 1}: days</span><input type="number" min={0} value={d || ''} onChange={e => put({ days: days.map((x, j) => (j === i ? Math.max(0, Math.floor(+e.target.value || 0)) : x)) })} /></label>
            {c.days.length > 0 && <button className="icon-button" title="Remove period" aria-label={`Remove period ${i + 1}`} onClick={() => put({ days: c.days.filter((_, j) => j !== i) }, `Removed custody period ${i + 1}.`)}><Icon name="trash" /></button>}
          </li>))}
      </ul>
      <button className="quiet add-enh" onClick={() => put(c.mode === 'dates' ? { periods: [...periods, { from: '' }] } : { days: [...days, 0] })}><Icon name="plus" />Add period</button>
      {warnings.length > 0 && <Warnings list={warnings} />}
      <div className="rate">
        <h3 id="rate">Conduct credit rate</h3>
        <span className="seg" role="group" aria-labelledby="rate">
          <button type="button" aria-pressed={auto} onClick={() => put({ rateOverride: undefined })}>From the charges{auto ? `: ${credits.tier.label}` : ''}</button>
          {TIERS.map(t => <button key={t.v} type="button" aria-pressed={!auto && credits.tier === t} title={t.note} onClick={() => put({ rateOverride: t.v })}>{t.label}</button>)}
        </span>
        <p className="muted small">{auto ? <>{credits.rule}. <cite>{credits.cite}</cite></> : credits.tier.note}</p>
        {auto && [0.5, 0.33].includes(credits.tier.v) && <Check checked={!!c.preOct2011} onChange={on => put({ preOct2011: on || undefined })}>Custody was before October 1, 2011</Check>}
      </div>
      <dl className="facts">
        <div><dt>Actual days</dt><dd>{credits.actual.toLocaleString()}</dd></div>
        <div><dt>Conduct credit</dt><dd>{credits.conduct.toLocaleString()}</dd></div>
        <div className="strong"><dt>Presentence credit</dt><dd>{credits.total.toLocaleString()} days</dd></div>
      </dl>
      <details className="why"><summary>How this was worked out<Icon name="down" /></summary><Steps steps={result.steps.filter(x => x.part === 'credits')} /></details>
    </div>
  );
}
