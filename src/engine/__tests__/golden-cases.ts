// The golden cases from BUILD_PLAN.md section 10. Expected values are the attorney's: never change one, stop and ask.
import { elementsOf, instructionByNum } from '../../data/calcrim';
import { OFFENSES } from '../../data/openpc';
import { calculate, type Result } from '../calculate';
import { instructionsForCount } from '../instructions';
import { upperAllowed } from '../terms';
import type { Scenario } from '../types';
import { count, enh, prior, ROW, scenario, TODAY } from './build';

export interface Check { what: string; expected: unknown; actual: unknown }
export interface Golden { n: number; title: string; inputs: string; checks: Check[] }
const run = (s: Scenario) => calculate(s, { today: TODAY });
const is = (what: string, expected: unknown, actual: unknown): Check => ({ what, expected, actual });
const months = (t: { months: number; days: number }) => (t.days ? `${t.months}m ${t.days}d` : t.months);
const triadOf = (o: Parameters<typeof count>[2], id: string) => (['low', 'mid', 'up'] as const).map(choice => months(run(scenario([count(1, id, { ...o, choice, upperBasis: 'stipulated' })])).counts[0].base));
const rate = (r: Result) => r.credits.tier.label;
const yes = (x: unknown[]) => (x.length ? 'yes' : 'no');
const warned = (r: Result, code: string) => r.warnings.some(w => w.code === code);
const misd = (days: number) => OFFENSES.find(o => o.severity === 'M' && o.sentence === `1-${days} DA JAIL`)!.id;

export function goldenCases(): Golden[] {
  const out: Golden[] = [];
  const add = (title: string, inputs: string, checks: Check[]) => out.push({ n: out.length + 1, title, inputs, checks });

  {
    const r = run(scenario([
      count(1, ROW.volManslaughter, { attempt: 'half', choice: 'low', enhancements: [enh('12022_5_a', { choice: 'low' }), enh('12022_7_a')] }),
      count(2, ROW.minorGun), count(3, ROW.ccw), count(4, ROW.ammo), count(5, misd(180)), count(6, misd(365)),
    ], { priors: [prior(1)] }));
    add('Baseline', '1 strike; 664/192(a) Low + 12022.5(a) Low + 12022.7(a); 29820, 25400(a)(2), 30305(a)(1) CS; two misdemeanors CS', [
      is('attempt triad', [18, 36, 66], triadOf({ attempt: 'half' }, ROW.volManslaughter)),
      is('principal', 'c1', r.principalId), is('principal base', 36, months(r.principalBase)), is('principal enhancements', 72, months(r.principalEnhancements)),
      is('each subordinate', [16, 16, 16], r.counts.slice(1, 4).map(c => months(c.contributes))),
      is('subordinates', 48, months(r.subordinates)), is('aggregate', 156, months(r.determinate)), is('misdemeanor days', 544, r.misdemeanorDays),
      is('confinement', 'state_prison', r.confinement.place), is('Prop 57 eligible', false, r.prop57!.eligible), is('presentence rate', '15%', rate(r)),
    ]);
  }
  {
    const r = run(scenario([count(1, ROW.volManslaughter, { attempt: 'half' })])), k = r.counts[0].classification;
    add('Bare attempted voluntary manslaughter', '0 strikes; 664/192(a) Middle', [
      is('term', 36, months(r.determinate)), is('serious', 'yes', yes(k.serious)), is('under (c)(39)', 'PC 1192.7(c)(39)', k.serious[0]?.cite), is('violent', 'no', yes(k.violent)),
      is('rate', 'PC 4019(f)', r.credits.cite), is('Prop 57 eligible', true, r.prop57!.eligible),
    ]);
  }
  {
    const r = run(scenario([count(1, ROW.adw, { attempt: 'half' })]));
    add('Attempted assault', '664/245(a)(1) Middle', [
      is('triad', [12, 18, 24], triadOf({ attempt: 'half' }, ROW.adw)), is('term', 18, months(r.determinate)),
      is('serious', 'no', yes(r.counts[0].classification.serious)), is('James M. warning', true, warned(r, 'attempted-assault')),
    ]);
  }
  {
    const u = run(scenario([count(1, ROW.murder, { attempt: 'murder_unpremeditated' })])), p = run(scenario([count(1, ROW.murder, { attempt: 'murder_premeditated' })]));
    add('Attempted murder', '664/187, unpremeditated and premeditated', [
      is('unpremeditated triad', [60, 84, 108], triadOf({ attempt: 'murder_unpremeditated' }, ROW.murder)),
      is('unpremeditated violent', 'PC 667.5(c)(12)', u.counts[0].classification.violent[0]?.cite), is('unpremeditated rate', '15%', rate(u)),
      is('premeditated', ['life', 84], [p.indeterminate[0]?.kind, p.indeterminate[0]?.min?.months]), is('premeditated rate', '15%', rate(p)),
    ]);
  }
  {
    const build = (status: 'imposed' | 'dismissed') => run(scenario([
      count(1, ROW.adw, { choice: 'up', upperBasis: 'stipulated', enhancements: [enh('12022_7_a', { status })] }), count(2, ROW.robbery2, { choice: 'up', upperBasis: 'stipulated' })]));
    const a = build('imposed'), b = build('dismissed');
    add('Principal flip', '245(a)(1) Upper + 12022.7(a); 211 second degree Upper; both CS. Then dismiss the 12022.7(a)', [
      is('principal', 'c1', a.principalId), is('total', 96, months(a.determinate)), is('principal after dismissal', 'c2', b.principalId), is('total after dismissal', 72, months(b.determinate)),
    ]);
  }
  {
    const r = run(scenario([count(1, ROW.robbery2, { mode: 'STAYED_654', group654: 'A' }), count(2, ROW.adw, { group654: 'A' })]));
    add('654 and the credits rule', '211 second degree stayed; 245(a)(1) executed', [
      is('term', 36, months(r.determinate)), is('rate', '15%', rate(r)), is('Prop 57 eligible', false, r.prop57!.eligible),
    ]);
  }
  {
    const r = run(scenario([count(1, ROW.burglary1)], { priors: [prior(1, { allege667a: true }), prior(2, { allege667a: true })] }));
    add('Third strike', '2 strikes, separate cases, 667(a) alleged; 459 first degree Middle', [
      is('minimum (months)', 300, r.indeterminate[0]?.min?.months), is('667(a) on the count', 120, months(r.determinate)), is('once only', 0, months(r.statusEnhancements)),
      is('determinate served first', true, r.steps.some(s => s.label === 'Order of service' && s.cite === 'PC 669')),
    ]);
  }
  {
    const r = run(scenario([count(1, ROW.receiving)], { priors: [prior(1), prior(2)] }));
    add('Prop 36 second-strike fallback', '2 strikes; 496(a) felony Middle', [is('term', 48, months(r.determinate)), is('life terms', 0, r.indeterminate.length), is('confinement', 'state_prison', r.confinement.place)]);
  }
  {
    const build = (notEstablishedFor1170h: boolean) => run(scenario([count(1, ROW.burglary2)], { priors: [prior(1, { romeroCountIds: ['c1'], notEstablishedFor1170h })] }));
    const a = build(false), b = build(true);
    add("Romero doesn't restore 1170(h)", '1 strike, Romero granted; 460(b) Middle. Then mark the prior not established', [
      is('term', 24, months(a.determinate)), is('confinement', 'state_prison', a.confinement.place),
      is('not established', 'county_jail_1170h', b.confinement.place), is('warning', true, warned(b, '1170h-override')),
    ]);
  }
  {
    const r = run(scenario([count(1, ROW.burglary2)], { custody: { mode: 'dates', days: [], periods: [{ from: '2026-01-01', to: '2026-01-03' }, { from: '2026-02-01', to: '2026-02-05' }] } }));
    add('County jail plus release estimate', '460(b) Middle; custody 1/1-1/3 and 2/1-2/5/2026; sentenced 6/1/2026', [
      is('actual', 8, r.credits.actual), is('conduct', 8, r.credits.conduct), is('total', 16, r.credits.total), is('confinement', 'county_jail_1170h', r.confinement.place),
      // 731 days less 16 is 715: 357 served + 356 conduct falls short by 2, 358 + 358 covers it.
      is('days left to serve', 358, r.release?.serve),
    ]);
  }
  {
    const r = run(scenario([count(1, ROW.robbery2)], { custody: { mode: 'days', periods: [], days: [101] } }));
    add('15% rounding', '101 actual days; 211', [is('conduct', 15, r.credits.conduct)]);
  }
  {
    const r = run(scenario([count(1, misd(365))]));
    add('Misdemeanor cap', 'a "1-365 DA JAIL" row', [is('days', 364, r.misdemeanorDays), is('cites PC 18.5', true, r.steps.some(s => s.cite.includes('PC 18.5')))]);
  }
  {
    const s = scenario([]), b2 = scenario([], { factors: { ...s.factors, aggravating: ['CRC 4.421(b)(2)'] } });
    const locked = run(scenario([count(1, ROW.burglary2, { choice: 'up' })]));
    add('SB 567 lock', 'Upper with each proof basis', [
      is('none', false, upperAllowed('none', s)), is('jury', true, upperAllowed('jury', s)), is('certified record, 4.421(b)(2)', false, upperAllowed('certified_record_fact_of_conviction', b2)),
      is('locked Upper computes as Middle', 24, months(locked.determinate)), is('and warns', true, warned(locked, 'upper-locked')),
    ]);
  }
  {
    const a = run(scenario([count(1, ROW.robbery2, { enhancements: [enh('12022_53_d'), enh('12022_7_a')] })])), b = run(scenario([count(1, ROW.robbery2, { enhancements: [enh('12022_5_a'), enh('12022_7_a')] })]));
    const stack = (r: Result) => r.warnings.filter(w => w.code.startsWith('stack-')).map(w => w.cite);
    add('Stacking', '211 with 12022.53(d) + 12022.7(a); then with 12022.5(a) + 12022.7(a)', [
      is('warning', ['PC 12022.53(f)'], stack(a)), is('determinate, with 12022.7(a)', 72, months(a.determinate)), is('life, from 12022.53(d)', 300, a.indeterminate[0]?.min?.months),
      is('second pair', [], stack(b)),
    ]);
  }
  {
    const build = (attempt: 'none' | 'half') => run(scenario([count(1, ROW.volManslaughter, { attempt, enhancements: [enh('12022_7_a')] })]));
    const done = build('none'), att = build('half');
    add('12022.7(g)', '12022.7(a) on completed 192(a), then on 664/192(a)', [
      is('completed', 'block', done.warnings.find(w => w.code === '12022.7g')?.level), is('enhancement added', 0, months(done.principalEnhancements)),
      is('attempt blocked', false, warned(att, '12022.7g')), is('enhancement added to the attempt', 36, months(att.principalEnhancements)),
    ]);
  }
  {
    const r = run(scenario([count(1, ROW.lewdForce, { enhancements: [enh('667_61', { tier: 1 })] })]));
    add('Alternative scheme', '288(b)(1) with 667.61 at 25 to life', [
      is('life minimum', [300], r.indeterminate.map(l => l.min?.months)), is('determinate', 0, months(r.determinate)), is('1385(c) banner', null, r.banner1385),
    ]);
  }
  {
    const r = run(scenario([count(1, ROW.robbery2), count(2, ROW.burglary1)], { priors: [prior(1, { allege667a: true })] }));
    add('667(a) once', '1 strike with 667(a) alleged; 211 and 459 first degree, CS', [is('667(a)', 60, months(r.statusEnhancements))]);
  }
  {
    const build = (violent: boolean) => rate(run(scenario([count(1, ROW.burglary1, { conditionalProved: { violent } })])));
    add('Flag "C" handling', '459 first degree (violent is "C")', [is('before the box is ticked', '50%', build(false)), is('after', '15%', build(true))]);
  }
  {
    const base = instructionsForCount(count(1, ROW.robbery2)), att = instructionsForCount(count(1, ROW.volManslaughter, { attempt: 'half' }));
    const more = instructionsForCount(count(1, ROW.robbery2, { enhancements: [enh('12022_5_a'), enh('12022_7_a')] }));
    const removed = instructionsForCount(count(1, ROW.robbery2, { calcrim: { added: [], removed: ['1600'] } }));
    add('CALCRIM suggestions', '211; 664/192(a); 12022.5(a) and 12022.7(a) added; 1600 removed from one count', [
      is('211', true, base.includes('1600')), is('664/192(a): 460', true, att.includes('460')),
      is('664/192(a): voluntary manslaughter', true, att.some(n => /Voluntary Manslaughter/.test(instructionByNum.get(n)!.title))),
      is('enhancements', true, more.includes('3146') && more.includes('3160')), is('without them', false, base.includes('3146') || base.includes('3160')),
      is('removed from count 1 only', [false, true], [removed.includes('1600'), instructionsForCount(count(2, ROW.robbery2)).includes('1600')]),
      is('elements in 1600', 6, elementsOf(instructionByNum.get('1600')!).length),
    ]);
  }
  return out;
}
