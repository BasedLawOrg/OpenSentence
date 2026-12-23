import { CDCR_CREDITS } from '../data/cdcrCredits';
import type { Result } from '../engine/calculate';
import { DateMath } from '../engine/dates';
import { fmtTerm } from '../engine/terms';
import type { Scenario, Warning } from '../engine/types';
import { Warnings } from './Charges';
import { Check, DateField, Pick, Steps, TermInput } from './controls';
import { Icon } from './icons';
import { missingText } from './why';

const days = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'day' : 'days'}`;

/** Plan sections 5.11 and 6.6: a county jail estimate, or a CDCR range. Never one date for prison. */
export function ReleaseDate({ s, result, warnings, edit }: { s: Scenario; result: Result; warnings: Warning[]; edit: (next: Scenario) => void }) {
  const { release: jail, cdcr, credits, confinement } = result, t = jail ?? cdcr, group = CDCR_CREDITS.groups[s.release.cdcrGroup];
  const missing = missingText(result), split = confinement.place === 'county_jail_1170h', shown = jail || (cdcr && s.release.showProjection);
  return (
    <div className="card pad">
      <div className="row">
        <DateField label="Sentencing date (blank means today)" value={s.sentencingDate} onChange={sentencingDate => edit({ ...s, sentencingDate })} />
        {split && <TermInput label="Mandatory supervision, PC 1170(h)(5)" value={s.mandatorySupervision} onChange={mandatorySupervision => edit({ ...s, mandatorySupervision })} />}
        {cdcr && <Pick label="CDCR credit group" value={s.release.cdcrGroup} options={(['A1', 'M', 'F'] as const).map(g => [g, CDCR_CREDITS.groups[g].label] as const)} onChange={v => v && edit({ ...s, release: { ...s.release, cdcrGroup: v } })} />}
      </div>
      {split && <p className="muted small">Advisory: for a split sentence, enter the part to be served on mandatory supervision. The court suspends a closing part of the term unless it finds that is not in the interests of justice. <cite>PC 1170(h)(5)(A)</cite></p>}
      {missing && <p className="error small">{missing}</p>}
      {warnings.length > 0 && <Warnings list={warnings} />}
      {!t && !result.indeterminate.length && <p className="muted">{s.counts.length ? 'There is no determinate term to project.' : 'Add a charge to see a release date.'}</p>}
      {t && (
        <dl className="facts">
          <div><dt>Term{jail && s.mandatorySupervision ? ' in custody' : ''}, ending {DateMath.fmtShort(t.termEnd)}</dt><dd>{days(t.termDays)}</dd></div>
          <div><dt>Presentence credit</dt><dd>− {days(credits.total)}</dd></div>
          <div className="strong"><dt>Balance</dt><dd>{days(t.rest)}</dd></div>
        </dl>)}
      {t && t.rest === 0 && <p>Presentence credit covers the whole term{t.excess > 0 ? `, with ${days(t.excess)} to spare` : ''}.</p>}
      {jail && (
        <section className="estimate" aria-label="County jail estimate">
          <h3>County jail estimate</h3>
          <p className="date">{DateMath.fmtLong(jail.date)}</p>
          <p className="muted small">{days(jail.serve)} left to serve after sentencing, with {days(jail.conduct)} of conduct credit at {credits.tier.label}.</p>
        </section>)}
      {cdcr && (
        <section className="estimate" aria-label="CDCR projection">
          <div className="bar"><h3>CDCR projection</h3><Check checked={s.release.showProjection} onChange={showProjection => edit({ ...s, release: { ...s.release, showProjection } })}>Show</Check></div>
          {s.release.showProjection && <>
            <div className="range">
              <div><span className="muted small">Earliest, {cdcr.rate.percent} credit throughout</span><p className="date">{DateMath.fmtLong(cdcr.earliest)}</p></div>
              <div><span className="muted small">Latest, no credit</span><p className="date">{DateMath.fmtLong(cdcr.latest)}</p></div>
            </div>
            <p className="muted small">A range, not a prediction. CDCR sets the credit group, can take credit away, and may award other credits not shown here.
              {' '}{group.label}, {cdcr.violent ? 'violent' : 'nonviolent'}: {cdcr.rate.percent}. <cite>{cdcr.rate.cite}{cdcr.verified && `, checked ${DateMath.fmtShort(DateMath.parse(cdcr.verified)!)}`}</cite></p>
            {result.misdemeanorDays > 0 && <p className="muted small">The {days(result.misdemeanorDays)} of misdemeanor time are not in this range.</p>}
          </>}
        </section>)}
      {shown && <details className="why"><summary>How this was worked out<Icon name="down" /></summary><Steps steps={result.steps.filter(x => x.part === 'release')} />{jail && <p className="muted small">{fmtTerm(result.determinate)} total. Estimate only; the sheriff computes the real date.</p>}</details>}
    </div>
  );
}
