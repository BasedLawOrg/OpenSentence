// Each rule in BUILD_PLAN.md section 5, with a case where it applies and one where it doesn't.
import { describe, expect, it } from 'vitest';
import { ENHANCEMENTS } from '../../data/enhancements';
import { BARE_PRIOR } from '../../data/factors';
import { OFFENSES, offenseById } from '../../data/openpc';
import { calculate } from '../calculate';
import { periodDays, TIERS } from '../credits';
import { DateMath } from '../dates';
import { computeRelease } from '../release';
import { addTerms, ageOn, misdemeanorRows, scaleTerm, term, upperAllowed } from '../terms';
import type { AttemptMode, Count, Scenario } from '../types';
import { count, enh, prior, ROW, scenario, TODAY } from './build';

const run = (counts: Count[], o: Partial<Scenario> = {}) => calculate(scenario(counts, o), { today: TODAY });
type R = ReturnType<typeof run>;
const m = (t: { months: number; days: number }) => { expect(t.days).toBe(0); return t.months; };
const codes = (r: R) => r.warnings.map(w => w.code);
const mins = (r: R) => r.indeterminate.map(l => l.min?.months ?? l.kind);
const kind = (r: R, i = 0) => ({ serious: !!r.counts[i].classification.serious.length, violent: !!r.counts[i].classification.violent.length });
const one = (row: string, o: Partial<Count> = {}, s: Partial<Scenario> = {}) => run([count(1, row, o)], s);

describe('term arithmetic', () => {
  it('uses 30-day months only for fractions, and drops part days', () => {
    expect(scaleTerm(term(16), 1, 3)).toEqual({ months: 5, days: 10 });
    expect(scaleTerm(term(16), 2, 3)).toEqual({ months: 10, days: 20 });
    expect(scaleTerm(term(12, 1), 1, 2)).toEqual({ months: 6, days: 0 });
    expect(addTerms(term(5, 10), term(5, 20))).toEqual({ months: 11, days: 0 });
    expect(scaleTerm(term(24), 1, 3)).toEqual(term(8));
  });
});

describe('5.1 punishment', () => {
  it('attempted second-degree robbery is 16 months, 2 or 3 years; first-degree is still half', () => {
    const t = (id: string, o: Partial<Count>) => m(one(id, { attempt: 'half', ...o }).determinate);
    for (const id of ['pc-86', 'pc-82']) {
      expect([t(id, { choice: 'low' }), t(id, { choice: 'mid' }), t(id, { choice: 'up', upperBasis: 'jury' })], id).toEqual([16, 24, 36]);
      expect(one(id, { attempt: 'half' }).steps.some(x => x.cite.includes('PC 213(b)')), id).toBe(true);
    }
    expect([t('pc-85', { choice: 'low' }), t('pc-82', { optionIndex: 1, choice: 'low' })]).toEqual([18, 18]);
    expect(m(one('pc-86').determinate)).toBe(36);
  });
  it('the Moody subordinate term: one-third of 2 years, doubled for a strike, is 16 months', () => {
    const r = run([count(1, ROW.volManslaughter, { choice: 'mid' }), count(2, 'pc-86', { attempt: 'half' })], { priors: [prior(1)] });
    expect(m(r.subordinates)).toBe(16);
  });
  it('17(b) uses the misdemeanor row and drops enhancements', () => {
    const r = one(ROW.adw, { reduced17b: true, enhancements: [enh('12022_7_a')] });
    expect([r.misdemeanorDays, m(r.determinate), kind(r).serious, r.confinement.place]).toEqual([364, 0, false, 'county_jail_misdemeanor']);
    expect(codes(r)).toContain('misdemeanor-enhancements');
  });
  it('17(b) with no misdemeanor row uses 364 days and warns; with several, asks', () => {
    const wob = OFFENSES.filter(o => o.severity === 'F' && o.wobbler);
    const none = one(wob.find(o => !misdemeanorRows(o).length)!.id, { reduced17b: true });
    expect([none.misdemeanorDays, codes(none).includes('17b-no-row')]).toEqual([364, true]);
    const many = wob.find(o => misdemeanorRows(o).length > 1)!;
    expect(codes(one(many.id, { reduced17b: true }))).toContain('17b-pick-row');
    expect(codes(one(many.id, { reduced17b: true, misdemeanorRowId: misdemeanorRows(many)[1].id }))).not.toContain('17b-pick-row');
  });
  it('17(b) is ignored on a straight felony', () => {
    const r = one(ROW.robbery2, { reduced17b: true });
    expect([m(r.determinate), codes(r).includes('17b-not-wobbler')]).toEqual([36, true]);
  });
  it('options need a pick', () => {
    expect(codes(one('pc-82'))).toContain('pick-option');
    const r = one('pc-82', { optionIndex: 1 });
    expect([m(r.determinate), codes(r).includes('pick-option')]).toEqual([48, false]);
  });
  it('murder uses its selector', () => {
    expect(mins(one(ROW.murder, { murderTerm: '20L' }))).toEqual([240]);
    expect(mins(one(ROW.murder, { murderTerm: 'LWOP' }))).toEqual(['lwop']);
    const r = one(ROW.murder);
    expect([r.indeterminate.length, codes(r).includes('murder-term')]).toEqual([0, true]);
  });
  it('attempts: protected victim, life offenses, and the wrong mode', () => {
    expect(mins(one(ROW.murder, { attempt: 'murder_premeditated', protectedVictim: true }))).toEqual([180]);
    const lifer = OFFENSES.find(o => o.severity === 'F' && o.sentence === 'LIFE')!.id;
    expect(m(one(lifer, { attempt: 'life_offense' }).determinate)).toBe(84);
    const half = one(lifer, { attempt: 'half' });
    expect([m(half.determinate), codes(half).includes('attempt-life')]).toEqual([84, true]);
    // Attempted murder has its own term, so the row's death-or-life choice doesn't matter.
    for (const attempt of ['murder_unpremeditated', 'murder_premeditated'] as const) expect(codes(one(ROW.murder, { attempt }))).not.toContain('pick-option');
    expect(codes(one(ROW.robbery2, { attempt: 'half' }))).not.toContain('attempt-mode');
    expect(codes(one(ROW.robbery2, { attempt: 'murder_unpremeditated' }))).toContain('attempt-mode');
  });
  it('a built-in attempt uses the row as is', () => expect(m(one(ROW.dissuade, { attempt: 'builtin' }).determinate)).toBe(36));
  it('an attempted misdemeanor is half the maximum', () => {
    const jail = OFFENSES.find(o => o.severity === 'M' && o.sentence === '1-365 DA JAIL')!.id;
    expect(one(jail, { attempt: 'half' }).misdemeanorDays).toBe(182);
  });
  it('unlisted terms are entered by the attorney', () => {
    const id = OFFENSES.find(o => o.severity === 'F' && o.sentence === '2-5 YRS')!.id;
    expect(codes(one(id))).toContain('enter-term');
    expect(m(one(id, { manualTerm: term(30) }).determinate)).toBe(30);
  });
});

describe('5.2 term choice', () => {
  const s = scenario([]);
  it('each proof basis', () => {
    expect((['none', 'stipulated', 'jury', 'court_after_waiver', 'certified_record_fact_of_conviction'] as const).map(b => upperAllowed(b, s))).toEqual([false, true, true, true, false]);
    for (const f of ['(b)(2)', '(b)(3)', '(b)(5)', '(c)']) expect(upperAllowed('certified_record_fact_of_conviction', { factors: { ...s.factors, aggravating: [`CRC 4.421${f}`] } })).toBe(false);
    expect(upperAllowed('certified_record_fact_of_conviction', { factors: { ...s.factors, aggravating: [BARE_PRIOR] } })).toBe(true);
  });
  it('locks enhancement triads too', () => {
    const e = (aggravatorBasis?: 'jury') => one(ROW.robbery2, { enhancements: [enh('12022_5_a', { choice: 'up', aggravatorBasis })] });
    expect([m(e().principalEnhancements), m(e('jury').principalEnhancements)]).toEqual([48, 120]);
  });
  it('the low-term presumption informs but never locks Middle', () => {
    const r = one(ROW.robbery2, { lowTermFactors: true });
    expect([m(r.determinate), codes(r).includes('low-presumptive')]).toEqual([36, true]);
    expect(codes(one(ROW.robbery2, { lowTermFactors: true, choice: 'low' }))).not.toContain('low-presumptive');
  });
  it('suggests youth under 26 at the offense', () => {
    const flag = (offenseDate: string) => one(ROW.robbery2, { offenseDate }, { dob: '2000-03-15' }).flags.some(f => f.id === 'youth-c1');
    expect([flag('2026-03-14'), flag('2026-03-15')]).toEqual([true, false]);
    expect(ageOn('2000-03-15', undefined)).toBeNull();
  });
});

describe('5.3 classification', () => {
  it('enhancements classify unless dismissed', () => {
    const k = (status: 'imposed' | 'punishment_struck' | 'dismissed') => kind(one(ROW.adw, { enhancements: [enh('12022_7_a', { status })] })).violent;
    expect([k('imposed'), k('punishment_struck'), k('dismissed')]).toEqual([true, true, false]);
  });
  it('a struck punishment adds no time', () => expect(m(one(ROW.adw, { enhancements: [enh('12022_7_a', { status: 'punishment_struck' })] }).determinate)).toBe(36));
  it('attempts: serious carries over, violent does not', () => expect(kind(one(ROW.robbery2, { attempt: 'half' }))).toEqual({ serious: true, violent: false }));
  it('attempted assault becomes serious only through a finding', () => {
    expect(kind(one(ROW.adw, { attempt: 'half', enhancements: [enh('12022_7_a')] }))).toEqual({ serious: true, violent: true });
  });
  it('checkbox facts (answers 6 and 8)', () => {
    const gun = (factProved: boolean) => kind(one(ROW.lewdForce, { attempt: 'half', enhancements: [enh('12022_3_a', { factProved })] }));
    expect([gun(false), gun(true)]).toEqual([{ serious: true, violent: false }, { serious: true, violent: true }]);
    const abuse = OFFENSES.find(o => o.code === 'PC' && o.section === '273a(a)' && o.severity === 'F')!.id;
    const gbi = (factProved: boolean) => kind(one(abuse, { enhancements: [enh('12022_95', { factProved })] }));
    expect([gbi(false).serious, gbi(true).serious, gbi(true).violent]).toEqual([false, true, false]);
  });
  it('gang findings (answer 4, Briceno)', () => {
    // Serious only if the defendant reoffends: no 667(a), third strike or prison bar in this case.
    const r = one(ROW.burglary2, { enhancements: [enh('186_22_b_1_A')] }, { priors: [prior(1, { allege667a: true }), prior(2)] });
    expect([kind(r), codes(r).includes('needs-review')]).toEqual([{ serious: false, violent: false }, false]);
    expect([r.indeterminate.length, m(r.statusEnhancements), m(r.determinate)]).toEqual([0, 0, 48 + 36]);
    expect(r.flags.find(f => f.id === 'future-strike')?.cite).toContain('Briceno');
    expect(one(ROW.burglary2, { enhancements: [enh('186_22_b_1_A', { status: 'dismissed' })] }).flags.some(f => f.id === 'future-strike')).toBe(false);
    // The finding can't bootstrap the 5-year term.
    expect(codes(one(ROW.burglary2, { enhancements: [enh('186_22_b_1_A'), enh('186_22_b_1_B')] }))).toContain('wrong-class');
    expect(codes(one(ROW.robbery2, { enhancements: [enh('186_22_b_1_C')] }))).not.toContain('wrong-class');
    const threat = (factProved: boolean) => kind(one(ROW.dissuade, { enhancements: [enh('186_22_b_1_A', { factProved })] })).violent;
    expect([threat(false), threat(true)]).toEqual([false, true]);
    // The box is only for extortion and PC 136.1.
    expect(kind(one(ROW.burglary2, { enhancements: [enh('186_22_b_1_A', { factProved: true })] })).violent).toBe(false);
  });
  it('vicarious 12022.53(e)(1) is violent and serious (answer 5)', () => expect(kind(one(ROW.adw, { enhancements: [enh('12022_53_e_1', { tier: 0 })] }))).toEqual({ serious: true, violent: true }));
  it('a stayed finding counts, and warns when it is the only reason', () => {
    const r = one(ROW.adw, { enhancements: [enh('12022_7_a', { status: 'stayed' })] });
    expect([kind(r).violent, r.credits.tier.label, m(r.determinate), codes(r).includes('stayed-finding')]).toEqual([true, '15%', 36, true]);
    expect(codes(one(ROW.robbery2, { enhancements: [enh('12022_7_a', { status: 'stayed' })] }))).not.toContain('stayed-finding');
  });
});

describe('5.4 strikes', () => {
  const two = [prior(1), prior(2)];
  it('doubles the base, never enhancements; Romero is per count', () => {
    const r = run([count(1, ROW.robbery2, { enhancements: [enh('12022_7_a')] }), count(2, ROW.robbery2)], { priors: [prior(1, { romeroCountIds: ['c2'] })] });
    expect([m(r.principalBase), m(r.principalEnhancements), m(r.subordinates)]).toEqual([72, 36, 12]);
  });
  it('two strikes: each Prop 36 exception brings a life term', () => {
    expect(mins(one(ROW.receiving, {}, { priors: two }))).toEqual([]);
    for (const x of ['drugQty', 'sexOffense', 'armedOrGbiIntent']) expect(mins(one(ROW.receiving, { prop36Exceptions: { [x]: true } }, { priors: two }))).toEqual([300]);
    expect(mins(one(ROW.receiving, {}, { priors: [prior(1), prior(2, { isSuperStrike: true })] }))).toEqual([300]);
    expect(mins(one(ROW.robbery2, {}, { priors: [prior(1), prior(2, { romeroCountIds: ['c1'] })] }))).toEqual([]);
  });
  it('the minimum is the greatest of the three options', () => {
    // Upper 9 years x 3 = 27.
    expect(mins(one(ROW.carjacking, { choice: 'up', upperBasis: 'jury' }, { priors: two }))).toEqual([324]);
    // 3 + 20 + 3 = 26 years with enhancements beats 25 and 9.
    const r = one(ROW.robbery2, { enhancements: [enh('12022_53_c'), enh('12022_7_a')] }, { priors: two });
    expect(mins(r)).toEqual([312]);
    // Dotson: the enhancements are also a separate determinate term.
    expect([m(r.determinate), r.steps.some(s => s.cite.includes('Dotson'))]).toEqual([276, true]);
    expect(mins(one(ROW.murder, { murderTerm: '15L' }, { priors: two }))).toEqual([540]);
  });
  it('a second strike doubles a life minimum but not LWOP', () => {
    expect(mins(one(ROW.murder, { murderTerm: '15L' }, { priors: [prior(1)] }))).toEqual([360]);
    expect(mins(one(ROW.murder, { murderTerm: 'LWOP' }, { priors: [prior(1)] }))).toEqual(['lwop']);
  });
  it('a super-strike dismissed for the count still counts, with a warning', () => {
    const r = (o: object) => one(ROW.receiving, {}, { priors: [prior(1), prior(2), prior(3, { isSuperStrike: true, ...o })] });
    const a = r({ romeroCountIds: ['c1'] }), b = r({});
    expect([mins(a), mins(b)]).toEqual([[300], [300]]);
    expect([codes(a), codes(b)].map(x => x.includes('super-strike-romero'))).toEqual([true, false]);
  });
  it('mandatory consecutive applies only with a strike', () => {
    const r = (priors: Scenario['priors']) => m(run([count(1, ROW.robbery2), count(2, ROW.robbery2, { mode: 'CC', mandatoryConsecutive: true })], { priors }).determinate);
    expect([r([]), r([prior(1)])]).toEqual([36, 96]);
  });
  it('warns when two strikes share a case', () => {
    expect(codes(one(ROW.robbery2, {}, { priors: [prior(1), prior(2, { proceedingGroup: 'SYNTH-001' })] }))).toContain('strikes-same-case');
    expect(codes(one(ROW.robbery2, {}, { priors: two }))).not.toContain('strikes-same-case');
  });
});

describe('5.5 aggregation', () => {
  it('a subordinate uses one-third of the middle term, even when Upper was picked', () => {
    const r = run([count(1, ROW.carjacking), count(2, ROW.robbery2, { choice: 'up', upperBasis: 'jury' })]);
    // Carjacking middle is 60 months, tied with robbery upper: the first count stays principal.
    expect([r.principalId, m(r.subordinates), m(r.determinate)]).toEqual(['c1', 12, 72]);
  });
  it('subordinate enhancements are cut to one-third, and never doubled', () => {
    const r = run([count(1, ROW.carjacking), count(2, ROW.robbery2, { enhancements: [enh('12022_b_1')] })], { priors: [prior(1)] });
    // One-third of 36, doubled, plus one-third of 12.
    expect([r.principalId, m(r.subordinates)]).toEqual(['c1', 28]);
  });
  it('a stayed count adds nothing and says so', () => {
    const r = run([count(1, ROW.robbery2), count(2, ROW.adw, { mode: 'STAYED_654', enhancements: [enh('12022_7_a')] })]);
    expect([m(r.determinate), r.steps.some(s => s.countId === 'c2' && s.cite === 'PC 654')]).toEqual([36, true]);
  });
  it('a tie goes to the lower total, in either order, and gives the other figure', () => {
    const jack = (n: number) => count(n, ROW.carjacking), rob = (n: number) => count(n, ROW.robbery2, { choice: 'up', upperBasis: 'jury' });
    for (const r of [run([jack(1), rob(2)]), run([rob(1), jack(2)])]) {
      expect(m(r.determinate)).toBe(72);
      expect(r.warnings.find(w => w.code === 'principal-tie')?.text).toContain('80m');
    }
    expect(codes(run([count(1, ROW.robbery2), count(2, ROW.robbery2)]))).not.toContain('principal-tie');
  });
  it('override wins and warns', () => {
    const r = run([count(1, ROW.robbery2), count(2, ROW.burglary2, { principalOverride: true })]);
    expect([r.principalId, m(r.determinate), codes(r).includes('principal-override')]).toEqual(['c2', 36, true]);
  });
  it('full-term counts sit outside the one-third chain', () => {
    const r = run([count(1, ROW.robbery2), count(2, ROW.lewdForce, { mode: 'FULL_TERM_CS', fullTermReason: '667.6(d)', enhancements: [enh('12022_7_a')] })], { priors: [prior(1)] });
    expect([r.principalId, m(r.fullTerm), m(r.determinate)]).toEqual(['c1', 192 + 36, 72 + 228]);
    expect(codes(one(ROW.robbery2, { mode: 'FULL_TERM_CS' }))).toContain('full-term-reason');
  });
  it('concurrent counts add nothing unless longer', () => {
    const a = run([count(1, ROW.robbery2), count(2, ROW.burglary2, { mode: 'CC' })]), b = run([count(1, ROW.burglary2), count(2, ROW.robbery2, { mode: 'CC' })]);
    expect([m(a.determinate), codes(a).includes('concurrent-longer')]).toEqual([36, false]);
    expect([m(b.determinate), m(b.aggregate), codes(b).includes('concurrent-longer')]).toEqual([36, 24, true]);
    expect(m(one(ROW.robbery2, { mode: 'CC' }, { priors: [prior(1, { allege667a: true })] }).determinate)).toBe(72 + 60);
  });
  it('654: warns unless exactly one count is executed', () => {
    const r = (a: Count['mode'], b: Count['mode']) => codes(run([count(1, ROW.robbery2, { mode: a, group654: 'A' }), count(2, ROW.adw, { mode: b, group654: 'A' })])).includes('654-group');
    expect([r('CS', 'CS'), r('STAYED_654', 'STAYED_654'), r('CS', 'STAYED_654')]).toEqual([true, true, false]);
  });
  it('667(a): one per case, adults only, serious current count, SB 1393', () => {
    const p = (o: object = {}) => prior(1, { allege667a: true, ...o });
    const t = (row: string, ...priors: Scenario['priors']) => m(one(row, {}, { priors: priors.map(x => ({ ...x, isStrike: false })) }).statusEnhancements);
    expect(t(ROW.robbery2, p(), { ...p(), id: 'p2' })).toBe(60);
    expect(t(ROW.robbery2, p(), prior(2, { allege667a: true }))).toBe(120);
    expect(t(ROW.robbery2, p({ juvenile: true }))).toBe(0);
    expect(t(ROW.robbery2, p({ sb1393Dismissed: true }))).toBe(0);
    expect(t(ROW.burglary2, p())).toBe(0);
  });
  it('667(a): each third-strike count, plus once for a separate serious determinate count', () => {
    const priors = [prior(1, { allege667a: true, romeroCountIds: ['c3'] }), prior(2, { romeroCountIds: ['c3'] })];
    const r = run([count(1, ROW.robbery2), count(2, ROW.robbery2), count(3, ROW.robbery2)], { priors });
    expect([m(r.onLifeCounts), m(r.statusEnhancements), m(r.determinate)]).toEqual([120, 60, 216]);
  });
  it('667.5(a) needs a violent count; 667.5(b) does not', () => {
    const t = (row: string, o: object) => m(one(row, {}, { priors: [prior(1, { isStrike: false, ...o })] }).statusEnhancements);
    expect([t(ROW.robbery2, { allege6675a: true }), t(ROW.adw, { allege6675a: true }), t(ROW.adw, { allege6675b: true })]).toEqual([36, 0, 12]);
  });
  it('Jones: no 667.5 term on a prior that carries 667(a)', () => {
    const t = (row: string, o: object) => m(one(row, {}, { priors: [prior(1, { isStrike: false, allege667a: true, allege6675a: true, allege6675b: true, ...o })] }).statusEnhancements);
    expect(t(ROW.robbery2, {})).toBe(60);
    expect(t(ROW.robbery2, { sb1393Dismissed: true })).toBe(36 + 12);
    // No serious count, so 667(a) isn't imposed and 667.5(b) still can be.
    expect(t(ROW.burglary2, {})).toBe(12);
  });
  it('gang finding on a life felony: 15-year minimum, no added term (Lopez, Montes, Jefferson)', () => {
    const gang = [enh('186_22_b_1_C')];
    const r = (o: Partial<Count>, priors: Scenario['priors'] = []) => { const x = one(ROW.murder, { enhancements: gang, ...o }, { priors }); return [...mins(x), m(x.determinate)]; };
    expect(r({ attempt: 'murder_premeditated' })).toEqual([180, 0]);
    expect(r({ attempt: 'murder_premeditated' }, [prior(1)])).toEqual([360, 0]);
    expect(r({ murderTerm: '25L' })).toEqual([300, 0]);
    // Life from an enhancement doesn't count.
    const e = one(ROW.robbery2, { enhancements: [...gang, enh('12022_53_d')] });
    expect([mins(e), m(e.determinate)]).toEqual([[300], 36 + 120]);
  });
  it('other status enhancements are added once, in full (answer 7)', () => {
    const e = [enh('12022_1_b')];
    expect(m(run([count(1, ROW.robbery2, { enhancements: e }), count(2, ROW.robbery2, { enhancements: e })]).determinate)).toBe(36 + 12 + 24);
  });
  it('life terms: stayed ones drop out; enhancements on them count in full', () => {
    const r = run([count(1, ROW.murder, { murderTerm: '25L', enhancements: [enh('12022_53_d'), enh('12022_1_b')] }), count(2, ROW.robbery2)]);
    expect([mins(r), m(r.determinate)]).toEqual([[300, 300], 60]);
    expect(m(one(ROW.murder, { murderTerm: '25L', enhancements: [enh('12022_b_1')] }).onLifeCounts)).toBe(12);
    expect(one(ROW.murder, { murderTerm: '25L', mode: 'STAYED_654' }).indeterminate).toEqual([]);
  });
  it('charged and dismissed counts are left out', () => {
    for (const status of ['charged', 'dismissed'] as const) expect(m(run([count(1, ROW.robbery2), count(2, ROW.robbery2, { status })]).determinate)).toBe(36);
  });
});

describe('5.6 alternative schemes', () => {
  it('667.61 needs a tier, and has LWOP (answer 9)', () => {
    expect(codes(one(ROW.lewdForce, { enhancements: [enh('667_61')] }))).toContain('pick-tier');
    expect(mins(one(ROW.lewdForce, { enhancements: [enh('667_61', { tier: 2 })] }))).toEqual(['lwop']);
  });
  it('the gang life minimum is the greater figure (answer 4)', () => {
    const r = (o: Partial<Count>) => mins(one(ROW.carjacking, { ...o, enhancements: [enh('186_22_b_4', { tier: 0 }), ...(o.enhancements ?? [])] }));
    expect(r({})).toEqual([180]);
    expect(r({ enhancements: [enh('12022_53_c')] })).toEqual([300]);
  });
});

describe('5.7 enhancement checks', () => {
  const on = (row: string, ...ids: string[]) => codes(one(row, { enhancements: ids.map(i => enh(i)) }));
  it('stacking', () => {
    expect(on(ROW.robbery2, '12022_7_a', '12022_7_b')).toContain('stack-gbi');
    expect(on(ROW.robbery2, '12022_b_1', '12022_5_a')).toContain('stack-weapon');
    expect(on(ROW.robbery2, '12022_53_b', '12022_5_a')).toContain('stack-firearm');
    expect(on(ROW.robbery2, '12022_53_b', '12022_53_c')).toContain('stack-12022.53');
    expect(on(ROW.robbery2, '12022_53_b', '12022_7_a').filter(c => c.startsWith('stack'))).toEqual([]);
    expect(codes(one(ROW.robbery2, { enhancements: [enh('12022_53_e_1', { tier: 0 }), enh('186_22_b_1_C')] }))).toContain('stack-gang-vicarious');
  });
  it('12022.7(g) covers homicide and arson, not kidnapping', () => {
    expect(on('pc-231', '12022_7_a')).toContain('12022.7g');
    expect(on(ROW.kidnap, '12022_7_a')).not.toContain('12022.7g');
  });
  it('GBI as an element warns; force likely to cause GBI does not', () => {
    expect(on('pc-115', '12022_7_a')).toContain('gbi-element');
    expect(on(ROW.force, '12022_7_a')).not.toContain('gbi-element');
  });
  it('base offense and class', () => {
    expect(on(ROW.adw, '12022_53_b')).toContain('wrong-base-offense');
    expect(on(ROW.robbery2, '12022_53_b')).not.toContain('wrong-base-offense');
    expect(on(ROW.burglary2, '186_22_b_1_B')).toContain('wrong-class');
  });
  it('step-downs: allowed from 12022.53, flagged elsewhere', () => {
    const r = (from: string, to: string) => one(ROW.robbery2, { enhancements: [enh(from, { stepDownTo: `pc-enh-${to}` })] });
    const a = r('12022_53_d', '12022_53_b'), b = r('12022_53_d', '12022_5_a'), c = r('12022_7_b', '12022_7_a');
    expect([m(a.determinate), m(b.determinate), m(c.determinate)]).toEqual([156, 84, 72]);
    expect(a.steps.some(s => s.cite.includes('Tirado')) && b.steps.some(s => s.cite.includes('McDavid'))).toBe(true);
    expect([a, b, c].map(x => codes(x).includes('step-down'))).toEqual([false, false, true]);
  });
  it('per-victim cap', () => expect(m(one('pc-17', { enhancements: [{ ...enh('x'), catalogId: 'vc-enh-23558', victims: 5 }] }).principalEnhancements)).toBe(36));
  it('1385(c) banner: two enhancements, or one that passes 20 years; not strikes', () => {
    expect(one(ROW.robbery2, { enhancements: [enh('12022_5_a'), enh('12022_7_a')] }).banner1385).toMatch(/Walker/);
    expect(one(ROW.robbery2, { enhancements: [enh('12022_53_c')] }).banner1385).toMatch(/Walker/);
    expect(one(ROW.robbery2, { enhancements: [enh('12022_7_a')] }).banner1385).toBeNull();
    expect(one(ROW.robbery2, {}, { priors: [prior(1)] }).banner1385).toBeNull();
  });
});

describe('5.8 place of confinement', () => {
  const place = (o: Partial<Scenario> = {}, c: Partial<Count> = {}, row: string = ROW.burglary2) => one(row, c, o).confinement.place;
  it('county jail only when nothing bars it', () => {
    expect(place()).toBe('county_jail_1170h');
    const p = { isStrike: false };
    expect(place({ priors: [prior(1, { ...p, isSeriousOrViolent: false })] })).toBe('county_jail_1170h');
    expect(place({ priors: [prior(1, p)] })).toBe('state_prison');
    expect(place({ priors: [prior(1, { juvenile: true })] })).toBe('state_prison'); // answer 3
    expect(place({ priorPc290: true })).toBe('state_prison');
    expect(place({ finding186_11: true })).toBe('state_prison');
    expect(place({}, {}, ROW.ammo)).toBe('state_prison');
  });
  it('drug weight and 12022(c) findings (answer 2)', () => {
    const drug = OFFENSES.find(o => o.code === 'HS' && o.section === '11352(a)' && o.severity === 'F' && o.pc1170h)!.id;
    expect(place({}, {}, drug)).toBe('county_jail_1170h');
    expect(place({}, { enhancements: [enh('12022_c')] }, drug)).toBe('state_prison');
    expect(place({}, { enhancements: [{ ...enh('x'), catalogId: 'hs-enh-11370_4_a', tier: 0 }] }, drug)).toBe('state_prison');
    expect(place({}, { enhancements: [enh('12022_c', { status: 'dismissed' })] }, drug)).toBe('county_jail_1170h');
  });
  it('one prison count sends everything to prison', () => expect(run([count(1, ROW.burglary2), count(2, ROW.robbery2)]).confinement.place).toBe('state_prison'));
  it('a split sentence shortens the custody part', () => {
    const r = one(ROW.burglary2, {}, { mandatorySupervision: term(12) });
    expect([m(r.determinate), r.release!.termDays]).toEqual([24, 365]);
  });
});

describe('5.10 presentence credits', () => {
  const credit = (counts: Count[], custody: Partial<Scenario['custody']> = {}) => run(counts, { custody: { mode: 'days', periods: [], days: [100], ...custody } }).credits;
  it('murder is 0%, even stayed; attempted murder is not', () => {
    expect(credit([count(1, ROW.murder, { murderTerm: '25L', mode: 'STAYED_654' }), count(2, ROW.burglary2)]).conduct).toBe(0);
    expect(credit([count(1, ROW.murder, { attempt: 'murder_unpremeditated' })]).conduct).toBe(15);
  });
  it('4019 drops an odd day; pre-2011 and override', () => {
    const c = [count(1, ROW.burglary2)];
    expect(credit(c, { days: [101] }).conduct).toBe(100);
    expect(credit(c, { preOct2011: true }).conduct).toBe(50);
    expect(credit(c, { rateOverride: 0.2 }).conduct).toBe(25);
    expect(codes(run(c, { custody: { mode: 'days', periods: [], days: [1], rateOverride: 0.2 } }))).toContain('rate-override');
  });
  it('merges overlaps (answer 11), counts open periods through today, and has no 4-day minimum (answer 12)', () => {
    const dates = (periods: Scenario['custody']['periods']) => credit([count(1, ROW.burglary2)], { mode: 'dates', periods });
    expect(dates([{ from: '2026-01-01', to: '2026-01-10' }, { from: '2026-01-08', to: '2026-01-12' }]).actual).toBe(12);
    expect(dates([{ from: '2026-01-01', to: '2026-01-10' }, { from: '2026-01-03', to: '2026-01-05' }]).actual).toBe(10);
    expect(dates([{ from: '2026-05-31' }]).actual).toBe(2);
    expect(dates([{ from: '2026-01-05', to: '2026-01-01' }]).actual).toBe(0);
    expect(dates([{ from: '2026-01-01', to: '2026-01-02' }]).conduct).toBe(2);
    const w = (b: string) => codes(run([count(1, ROW.burglary2)], { custody: { mode: 'dates', days: [], periods: [{ from: '2026-01-01', to: '2026-01-10' }, { from: b, to: '2026-01-20' }] } }));
    expect([w('2026-01-10').includes('custody-overlap'), w('2026-01-11').includes('custody-overlap')]).toEqual([true, false]);
  });
});

describe('custody warnings', () => {
  const w = (sentencingDate: string | undefined, periods: Scenario['custody']['periods']) => {
    const r = run([count(1, ROW.burglary2)], { sentencingDate, custody: { mode: 'dates', days: [], periods } });
    return [r.credits.actual, ...codes(r).filter(c => c.startsWith('custody'))];
  };
  it('a blank row is ignored, and an open period runs through sentencing', () => {
    expect(w(undefined, [{ from: '' }])).toEqual([0]);
    expect(w('2026-06-01', [{ from: '2026-05-31' }])).toEqual([2]);
    expect(w('2026-07-01', [{ from: '2026-05-31' }])).toEqual([32]);
    expect(w('2026-05-01', [{ from: '2026-04-01', to: '2026-05-02' }])).toEqual([32, 'custody-after']);
    expect(w('2026-05-31', [{ from: '2026-05-30' }])).toEqual([2]);
    expect(w('2026-05-01', [{ from: '2026-05-30' }])).toEqual([0, 'custody-dates']);
    expect(w(undefined, [{ from: '2026-08-01' }])).toEqual([0, 'custody-dates']);
  });
  it('a row shows its own days', () => expect([periodDays({ from: '2026-01-01', to: '2026-01-02' }, TODAY), periodDays({ from: '', to: '2026-01-02' }, TODAY)]).toEqual([2, null]));
});

describe('5.11 release', () => {
  it('serves the fewest days that cover the rest, at every tier', () => {
    for (const tier of TIERS) for (const pre of [0, 7, 100]) {
      const r = computeRelease(term(12), 0, pre, tier, new Date(2026, 0, 1));
      expect(r.serve + tier.credit(r.serve)).toBeGreaterThanOrEqual(r.rest);
      expect(r.serve - 1 + tier.credit(r.serve - 1)).toBeLessThan(r.rest);
    }
  });
  it('credit beyond the term means release now', () => {
    const r = computeRelease(term(1), 0, 40, TIERS[4], new Date(2026, 0, 1));
    expect([r.serve, r.excess]).toEqual([0, 9]);
  });
  it('prison gives a range, hidden with a life term', () => {
    const r = one(ROW.adw, {}, { sentencingDate: '2026-01-01' });
    expect([r.release, r.cdcr!.latest.getFullYear(), r.cdcr!.earliest < r.cdcr!.latest]).toEqual([null, 2029, true]);
    expect(codes(r)).not.toContain('cdcr-unverified');
    expect([r.cdcr!.termDays, r.cdcr!.rest]).toEqual([1096, 1096]);
    const serve = (id: string, cdcrGroup: 'A1' | 'M' | 'F') => { const p = one(id, {}, { sentencingDate: '2026-01-01', release: { cdcrGroup, showProjection: true } }).cdcr!; return DateMath.diffDays(p.start, p.earliest); };
    expect((['A1', 'M', 'F'] as const).map(g => serve(ROW.adw, g))).toEqual([548, 366, 366]);
    expect((['A1', 'M', 'F'] as const).map(g => serve(ROW.robbery2, g))).toEqual([731, 731, 548]);
    expect(one(ROW.murder, { murderTerm: '15L' }).cdcr).toBeNull();
  });
});

describe('5.12 flags', () => {
  const ids = (r: R) => r.flags.map(f => f.id);
  it('derives consequences', () => {
    expect(ids(one(ROW.lewdForce))).toEqual(expect.arrayContaining(['new-strike', 'sex-registration', 'super-strike', 'confinement', 'credits', 'prop57']));
    const quiet = ids(one(ROW.burglary2));
    for (const id of ['new-strike', 'sex-registration', 'super-strike', 'probation-gbi']) expect(quiet).not.toContain(id);
    expect(ids(one(ROW.robbery2, { enhancements: [enh('12022_53_b'), enh('12022_7_a')] }))).toEqual(expect.arrayContaining(['probation-12022.53', 'probation-firearm', 'probation-gbi']));
  });
});

describe('every row and enhancement', () => {
  const modes: AttemptMode[] = ['none', 'half'];
  const check = (r: R) => {
    for (const s of r.steps) if (!s.cite.trim() || /NaN|undefined/.test(s.value + s.label)) throw new Error(JSON.stringify(s));
    expect(addTerms(...r.counts.map(c => c.contributes), r.statusEnhancements)).toEqual(r.aggregate);
  };
  it('computes, cites every step, and adds up', () => {
    for (const o of OFFENSES) if (o.severity !== 'I') for (const attempt of modes) check(one(o.id, { attempt, mode: 'CS' }, { priors: [prior(1, { allege667a: true })] }));
    for (const e of ENHANCEMENTS) for (const row of [ROW.robbery2, ROW.burglary2]) {
      const c = (n: number) => count(n, row, { enhancements: [{ id: 'e', catalogId: e.id, status: 'imposed', tier: 0, choice: 'low' }] });
      check(run([c(1), c(2)], { priors: [prior(1), prior(2, { allege667a: true })] }));
    }
  });
  it('the test rows are what they claim to be', () => expect(Object.values(ROW).map(id => offenseById.get(id)!.section)).toEqual(
    ['192(a)', '187(a)', '211', '245(a)(1)', '245(a)(4)', '459', '460(b)', '496(a)', '29820(b)', '25400(a)(2)', '30305(a)(1)', '288(b)(1)', '215(a)', '207(a)', '136.1(c)(1)']));
});
