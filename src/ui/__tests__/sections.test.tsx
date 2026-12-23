import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AGGRAVATING } from '../../data/factors';
import { calculate } from '../../engine/calculate';
import { count, enh, prior, ROW, scenario, TODAY } from '../../engine/__tests__/build';
import type { Scenario } from '../../engine/types';
import { Custody } from '../Custody';
import { Factors } from '../Factors';
import { Flags } from '../Flags';
import { JuryInstructions } from '../JuryInstructions';
import { Reader, type View } from '../Reader';
import { ReleaseDate } from '../Release';

const none = () => {}, run = (s: Scenario) => calculate(s, { today: TODAY });
const text = (x: React.ReactNode) => renderToStaticMarkup(x).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const release = (s: Scenario) => text(<ReleaseDate s={s} result={run(s)} warnings={[]} edit={none} />);
const read = (view: View, s = scenario([])) => text(<Reader view={view} s={s} edit={none} show={none} onClose={none} />);

describe('release section', () => {
  const on = { sentencingDate: '2026-01-01', release: { cdcrGroup: 'A1' as const, showProjection: true } };
  it('gives one date for county jail and a range for prison', () => {
    const jail = release(scenario([count(1, ROW.burglary2)], on)), prison = release(scenario([count(1, ROW.robbery2)], on));
    expect(jail).toContain('County jail estimate'); expect(jail).not.toContain('CDCR');
    for (const t of ['Earliest, 33.3%', 'Latest, no credit', '15 CCR § 3043.2(b)(2)(B)']) expect(prison).toContain(t);
    expect(prison).not.toContain('County jail estimate');
  });
  it('gives no date for a life term or an empty case', () => {
    expect(release(scenario([count(1, ROW.murder, { murderTerm: '25L' })], on))).not.toMatch(/Earliest|estimate|Balance/);
    expect(release(scenario([], on))).toContain('Add a charge');
  });
  it('credit over the whole term says so', () => expect(release(scenario([count(1, ROW.burglary2)], { ...on, custody: { mode: 'days', periods: [], days: [900] } }))).toContain('covers the whole term'));
});

describe('the other sections', () => {
  it('open custody runs to sentencing, and the row matches the total', () => {
    const s = scenario([count(1, ROW.burglary2)], { sentencingDate: '2027-01-15', custody: { mode: 'dates', periods: [{ from: '2027-01-01' }], days: [] } });
    expect(text(<Custody s={s} result={run(s)} warnings={[]} edit={none} />)).toMatch(/15 days *to sentencing.*Actual days 15 /);
  });
  it('render with and without counts', () => {
    const full = scenario([count(1, ROW.robbery2, { offenseDate: '2024-01-01', enhancements: [enh('12022_53_b')] })],
      { dob: '2002-01-01', priors: [prior(1)], factors: { aggravating: AGGRAVATING.map(f => f.id), mitigating: [], lowTerm: [], mit1385c: [], notes: '', proof: { 'CRC 4.421(b)(2)': 'certified_record_fact_of_conviction' } } });
    for (const s of [scenario([]), full]) {
      text(<Custody s={s} result={run(s)} warnings={[]} edit={none} />); text(<Flags result={run(s)} />); text(<JuryInstructions s={s} edit={none} show={none} />);
    }
    const f = text(<Factors s={full} result={run(full)} edit={none} show={none} />);
    expect(f).toContain('Age 22 at the offense: consider the youth factor');
    expect(f.split('proves only that a prior conviction exists')).toHaveLength(2);
    expect(text(<JuryInstructions s={full} edit={none} show={none} />)).toMatch(/1600 Robbery.*3146.*3100/);
  });
  it('the reader shows elements in order, and the credit line', () => {
    const s = scenario([count(1, ROW.robbery2)]), e = read({ elements: 'c1' }, s);
    expect(e).toMatch(/Elements of count 1: PC 211.*CALCRIM 1600.*1\. The defendant took property.*AND.*6\. When the defendant used force/);
    const t = read({ num: '1600' });
    expect(t).toContain('Judicial Council of California Criminal Jury Instructions (2026 ed., Oct. 2026 supp.), CALCRIM No. 1600.');
    for (const x of ['Bench Notes', 'Authority', 'New January 2006']) expect(t).toContain(x);
  });
});
