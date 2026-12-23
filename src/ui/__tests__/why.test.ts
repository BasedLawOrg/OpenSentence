import { describe, expect, it } from 'vitest';
import { calculate } from '../../engine/calculate';
import { count, enh, prior, ROW, scenario, TODAY } from '../../engine/__tests__/build';
import { OFFENSES } from '../../data/openpc';
import { countTerm, missingText, summaryLines, totalText } from '../why';

const misd = OFFENSES.find(o => o.severity === 'M' && o.sentence === '1-180 DA JAIL')!.id;
const cases = {
  mixed: scenario([
    count(1, ROW.robbery2, { enhancements: [enh('12022_53_b'), enh('12022_1_b')] }), count(2, ROW.adw), count(3, ROW.minorGun, { mode: 'CC' }), count(4, misd),
    count(5, ROW.lewdForce, { mode: 'FULL_TERM_CS', fullTermReason: '667.6(c)' }), count(6, ROW.force, { mode: 'STAYED_654', group654: 'A' }),
  ], { priors: [prior(1, { allege667a: true }), prior(2, { allege6675a: true, isStrike: false })] }),
  thirdStrike: scenario([count(1, ROW.robbery2, { enhancements: [enh('12022_5_a')] })], { priors: [prior(1, { allege667a: true }), prior(2)] }),
  gunLife: scenario([count(1, ROW.robbery2, { enhancements: [enh('12022_53_d')] })]),
  murder: scenario([count(1, ROW.murder, { murderTerm: '25L', enhancements: [enh('12022_b_1')] })]),
  jail: scenario([count(1, ROW.receiving)]),
  misdemeanor: scenario([count(1, misd)]),
};
describe('summary card', () => {
  it('has a cited step behind every number it shows', () => {
    for (const [name, s] of Object.entries(cases)) for (const l of summaryLines(calculate(s, { today: TODAY }))) {
      if (['—', '0', '0 days'].includes(l.value)) continue;
      expect(l.steps.length, `${name}: ${l.label}`).toBeGreaterThan(0);
      for (const x of l.steps) expect(x.cite, `${name}: ${x.label}`).toBeTruthy();
    }
  });
  it('explains only the line it sits on', () => {
    const r = calculate(cases.mixed, { today: TODAY }), line = (id: string) => summaryLines(r).find(l => l.id === id)!;
    expect(line('principal-enh').steps.every(s => s.countId === r.principalId && s.part === 'enhancement')).toBe(true);
    expect(line('principal-base').steps.some(s => s.part === 'enhancement')).toBe(false);
    expect(line('aggregate').steps.at(-1)!.label).toBe('Determinate total');
  });
  it('says when a count is missing from the total', () => {
    const r = calculate(scenario([count(1, ROW.adw), count(2, ROW.murder)]), { today: TODAY });
    expect(missingText(r)).toBe('Count 2 needs your input and is not in this total.');
    expect(missingText(calculate(cases.mixed, { today: TODAY }))).toBe('');
  });
  it('writes the total and each row in plain terms', () => {
    const text = (k: keyof typeof cases) => { const r = calculate(cases[k], { today: TODAY }); return [totalText(r), ...r.counts.map(c => countTerm(c, r))]; };
    expect(text('gunLife')).toEqual(['3y + 25 to life', '3y + 25 to life']);
    expect(text('murder')).toEqual(['1y + 25 to life', '1y + 25 to life']);
    expect(text('misdemeanor')).toEqual(['180 days', '180d']);
    expect(text('jail')).toEqual(['2y', '2y']);
  });
});
