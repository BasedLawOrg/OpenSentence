import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import texts from '../../data/generated/texts.json';
import { calculate } from '../../engine/calculate';
import { count, enh, prior, ROW, scenario, TODAY } from '../../engine/__tests__/build';
import { addTerms, compareTerms } from '../../engine/terms';
import type { Case, Scenario } from '../../engine/types';
import { ReportPages } from '../Report';
import { DEFAULT_SECTIONS, incarcerationRows, SECTIONS, totals, type ReportOptions } from '../sections';

const run = (s: Scenario) => calculate(s, { today: TODAY });
const baseline = scenario([
  count(1, ROW.volManslaughter, { attempt: 'half', choice: 'low', enhancements: [enh('12022_5_a', { choice: 'low' }), enh('12022_7_a')] }),
  count(2, ROW.minorGun), count(3, ROW.ccw), count(4, ROW.ammo),
], { priors: [prior(1)] });
const terms = (s: Scenario) => incarcerationRows(s, run(s)).map(x => [x.section, x.ps, x.term]);

const page = (scenarios: Scenario[], o: Partial<ReportOptions> = {}) => {
  const c: Case = { id: 'SYNTH-001', last: 'Doe', first: 'Jane', caseNo: 'SYNTH-001', status: 'Open', createdAt: '2026-06-01', scenarios, activeScenarioId: scenarios[0].id };
  return renderToStaticMarkup(<ReportPages c={c} today={TODAY} texts={texts} options={{ scenarioIds: scenarios.map(s => s.id), sections: SECTIONS.map(([k]) => k), benchNotes: false, cdcr: false, ...o }} />).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
};

describe('incarceration table', () => {
  it('the golden baseline', () => {
    expect(terms(baseline)).toEqual([['PC 664/192(a)', 'P', '3y'], ['PC 12022.5(a)', '', '3y'], ['PC 12022.7(a)', '', '3y'], ['PC 29820(b)', 'S', '1y 4m'], ['PC 25400(a)(2)', 'S', '1y 4m'], ['PC 30305(a)(1)', 'S', '1y 4m']]);
    expect(incarcerationRows(baseline, run(baseline))[0]).toMatchObject({ terms: { low: '1y 6m', mid: '3y', up: '5y 6m' }, choice: 'low', run: 'CS' });
  });
  it('a subordinate count and its enhancement each show one-third', () => {
    const s = scenario([count(1, ROW.carjacking, { enhancements: [enh('12022_53_b')] }), count(2, ROW.adw, { enhancements: [enh('12022_7_a')] })]), r = run(s);
    expect(terms(s).slice(2)).toEqual([['PC 245(a)(1)', 'S', '1y'], ['PC 12022.7(a)', '', '1y']]);
    expect(totals(r).slice(2, 4)).toEqual([['Subordinate terms', '12m (1y)'], ['Subordinate conduct enhancements', '12m (1y)']]);
    expect(compareTerms(addTerms(r.subordinateBase, r.subordinateEnhancements), r.subordinates)).toBe(0);
  });
  it('life terms sit on the line that carries them, and a struck term counts for nothing', () => {
    expect(terms(scenario([count(1, ROW.robbery2, { enhancements: [enh('12022_53_d')] })])).map(x => x[2])).toEqual(['3y', '25 to life']);
    expect(terms(scenario([count(1, ROW.murder, { murderTerm: '25L', enhancements: [enh('12022_b_1')] })])).map(x => x[2])).toEqual(['25 to life', '1y']);
    expect(terms(scenario([count(1, ROW.robbery2, { enhancements: [enh('12022_7_a', { status: 'punishment_struck' })] })])).map(x => x[2])).toEqual(['3y', '—']);
    expect(Object.fromEntries(totals(run(scenario([count(1, ROW.murder, { murderTerm: 'LWOP' })]))))).toMatchObject({ 'Total indeterminate': '0', 'Life without parole': '1', Death: '0' });
  });
});

describe('report', () => {
  it('has every section, and a complete footer on each sheet', () => {
    const t = page([baseline]);
    for (const x of ['Sentencing report', 'Incarceration summary', 'Calculation steps', 'Custody credits and release date', 'Flags', 'Factors in aggravation', 'Elements', 'Jury instructions', 'Punishment text', 'Statute text']) expect(t).toContain(x);
    expect(t).toContain('Jane Doe Printed 06/01/2026 Open P.C. data 2026-12-23 CALCRIM 2026 ed., Oct. 2026 supp. Estimate. Verify against current law.');
    expect(t).toContain('PC § 664 Open P.C. has no text for this section.');
  });
  it('keeps the CDCR projection and bench notes out unless asked', () => {
    expect(page([baseline])).not.toMatch(/Earliest|Latest|CDCR projection|sua sponte/);
    expect(page([baseline], { cdcr: true })).toMatch(/Advisory, not court-determined.*Earliest, 33\.3%/);
    expect(page([baseline], { benchNotes: true })).toContain('sua sponte');
    expect([DEFAULT_SECTIONS.includes('instructions'), DEFAULT_SECTIONS.includes('statutes')]).toEqual([false, false]);
  });
  it('prints each scenario, but shared texts once, and carries the warnings', () => {
    const other = { ...baseline, id: 'SYNTH-002', name: 'Offer', counts: [count(1, ROW.adw, { attempt: 'half' })] }, t = page([baseline, other]);
    expect(t.split('Incarceration summary')).toHaveLength(3);
    expect(t.split('PC § 192 ')).toHaveLength(2);
    expect(t).toMatch(/Points to check.*James M\./);
  });
  it('an empty scenario still prints', () => expect(page([scenario([])], { cdcr: true })).toContain('No charges.'));
});
