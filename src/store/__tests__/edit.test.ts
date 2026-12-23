import { describe, expect, it } from 'vitest';
import { offenseById, OFFENSES } from '../../data/openpc';
import { enhancementById, ENHANCEMENTS } from '../../data/enhancements';
import { calculate, stepDowns } from '../../engine/calculate';
import { ROW, TODAY, count, prior, scenario } from '../../engine/__tests__/build';
import { newCase, newScenario } from '../cases';
import { addCount, addInstruction, addPrior, addScenario, attemptModes, cloneScenario, execute654, newEnhancement, patchCount, patchPrior, removeCount, removeInstruction, removeScenario, setFactorProof, setPrincipal, setRomero, setStrikeCount, toggleFactor } from '../edit';
import { instructionsForCount } from '../../engine/instructions';
import { checkCases } from '../validate';

const row = (id: string) => offenseById.get(id)!;
describe('scenario edits', () => {
  it('numbers counts and picks the attempt that fits', () => {
    let s = addCount(newScenario('A'), row(ROW.robbery2));
    s = addCount(s, row(ROW.murder), true);
    s = addCount(s, row(ROW.robbery2), true);
    expect(s.counts.map(c => [c.n, c.attempt])).toEqual([[1, 'none'], [2, 'murder_unpremeditated'], [3, 'half']]);
    s = removeCount(s, s.counts[1].id);
    expect(addCount(s, row(ROW.adw)).counts.map(c => c.n)).toEqual([1, 3, 4]);
    for (const o of OFFENSES.filter(x => x.severity === 'F' || x.severity === 'M')) expect(attemptModes(o).length).toBeGreaterThan(0);
  });
  it('removing a count forgets its Romero dismissals', () => {
    const s = setRomero(scenario([count(1, ROW.robbery2), count(2, ROW.adw)], { priors: [prior(1)] }), 'p1', ['c1', 'c2'], true);
    expect(removeCount(s, 'c1').priors[0].romeroCountIds).toEqual(['c2']);
    expect(setRomero(s, 'p1', ['c1'], false).priors[0].romeroCountIds).toEqual(['c2']);
  });
  it('the strike control adds blank priors and never removes a filled-in one', () => {
    let s = setStrikeCount(newScenario('A'), 2);
    expect(s.priors.map(p => p.section)).toEqual(['Prior 1', 'Prior 2']);
    s = patchPrior(s, s.priors[0].id, { section: 'PC 211' });
    s = setStrikeCount(s, 0);
    expect(s.priors.map(p => p.section)).toEqual(['PC 211']);
    expect(new Set(addPrior(s).priors.map(p => p.proceedingGroup)).size).toBe(2);
  });
  it('executing one count of a PC 654 group stays the others', () => {
    const s = scenario([count(1, ROW.robbery2, { group654: 'A' }), count(2, ROW.adw, { group654: 'A' }), count(3, ROW.adw)]);
    const a = execute654(s, 'A', 'c1'), b = execute654(a, 'A', 'c2');
    expect(a.counts.map(c => c.mode)).toEqual(['CS', 'STAYED_654', 'CS']);
    expect(b.counts.map(c => c.mode)).toEqual(['STAYED_654', 'CS', 'CS']);
  });
  it('keeps one principal override at most', () => {
    const s = setPrincipal(setPrincipal(scenario([count(1, ROW.robbery2), count(2, ROW.adw)]), 'c1'), 'c2');
    expect(s.counts.map(c => !!c.principalOverride)).toEqual([false, true]);
    expect(setPrincipal(s, null).counts.some(c => c.principalOverride)).toBe(false);
  });
  it('clones, switches and removes scenarios, but keeps the last one', () => {
    const c = newCase({ last: 'Doe', first: 'Jane', status: 'Open' }), first = c.scenarios[0];
    const copy = cloneScenario(addCount(first, row(ROW.adw)), 'Offer'), two = addScenario(c, copy);
    expect([two.activeScenarioId, two.scenarios.length, copy.counts.length]).toEqual([copy.id, 2, 1]);
    expect(removeScenario(two, copy.id).activeScenarioId).toBe(first.id);
    expect(removeScenario(c, first.id)).toBe(c);
  });
  it('makes nothing the import check would refuse', () => {
    let s = setStrikeCount(newScenario('A'), 2);
    for (const id of [ROW.robbery2, ROW.murder, ROW.adw]) s = addCount(s, row(id), true);
    s = setPrincipal(patchCount(s, s.counts[0].id, { enhancements: ENHANCEMENTS.map(newEnhancement) }), s.counts[2].id);
    const c = { ...newCase({ last: 'Doe', first: 'Jane', status: 'Open' }), scenarios: [s], activeScenarioId: s.id };
    expect(checkCases(JSON.parse(JSON.stringify([c])))).toHaveLength(1);
    expect(() => calculate(s, { today: TODAY })).not.toThrow();
  });
  it('steps PC 12022.53 down only to a lesser subdivision or another firearm enhancement', () => {
    const d = (x: string) => enhancementById.get(`pc-enh-${x}`)!;
    expect(stepDowns(d('12022_53_d')).slice(0, 2)).toEqual(['pc-enh-12022_53_c', 'pc-enh-12022_53_b']);
    expect(stepDowns(d('12022_53_b')).some(x => x.includes('12022_53'))).toBe(false);
    expect(stepDowns(d('12022_7_a'))).toEqual([]);
    for (const id of stepDowns(d('12022_53_d'))) expect(enhancementById.has(id)).toBe(true);
  });
});

describe('factors and instructions', () => {
  it('unticking an aggravating factor drops its proof', () => {
    const id = 'CRC 4.421(a)(2)', on = setFactorProof(toggleFactor(scenario([]), 'aggravating', id, true), id, 'jury');
    expect([on.factors.aggravating, on.factors.proof]).toEqual([[id], { [id]: 'jury' }]);
    const off = toggleFactor(on, 'aggravating', id, false);
    expect([off.factors.aggravating, off.factors.proof]).toEqual([[], {}]);
  });
  it('adds and removes instructions on one count or the whole case', () => {
    const s = scenario([count(1, ROW.robbery2), count(2, ROW.robbery2)]), list = (x: typeof s, i = 0) => instructionsForCount(x.counts[i]);
    const gone = removeInstruction(s, 'c1', '1600');
    expect([list(gone).includes('1600'), list(gone, 1).includes('1600')]).toEqual([false, true]);
    const back = addInstruction(gone, 'c1', '1600');
    expect(list(back)).toEqual(list(s));
    const extra = addInstruction(s, 'c1', '3400');
    expect([list(extra).at(-1), removeInstruction(extra, 'c1', '3400').counts[0].calcrim]).toEqual(['3400', { added: [], removed: [] }]);
    const whole = addInstruction(addInstruction(s, null, '220'), null, '220');
    expect([whole.instructions.extra, removeInstruction(whole, null, '220').instructions.extra]).toEqual([['220'], []]);
  });
});
