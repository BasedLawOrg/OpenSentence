import { describe, expect, it } from 'vitest';
import { searchCharges } from '../search';

const cites = (q: string, n = 3) => searchCharges(q).slice(0, n).map(h => `${h.offense.code} ${h.offense.section} ${h.offense.severity}`);
describe('charge search', () => {
  it('reads a section with or without parentheses, code or spaces', () => {
    for (const q of ['245a1', '245(a)(1)', 'PC 245(a)(1)', 'pc245a1', '245 (a)(1)']) expect(cites(q, 2), q).toEqual(['PC 245(a)(1) F', 'PC 245(a)(1) M']);
    expect(cites('hs 11352a', 1)).toEqual(['HS 11352(a) F']);
  });
  it('puts the exact section first and keeps 288 apart from 288.5', () => {
    expect(cites('211', 1)).toEqual(['PC 211 F']);
    expect(searchCharges('288.5').every(h => h.offense.section.startsWith('288.5'))).toBe(true);
    expect(searchCharges('2885').some(h => h.offense.section === '288.5')).toBe(false);
  });
  it('reads 664 as an attempt', () => {
    for (const q of ['664/187', '664-187', '664(a)/187(a)', '187/664', 'pc 664/187']) {
      const [h] = searchCharges(q);
      expect([h.offense.base, h.attempt], q).toEqual(['187', true]);
    }
    expect(searchCharges('187')[0].attempt).toBe(false);
  });
  it('finds words, alone or with a section, and only charges', () => {
    expect(searchCharges('robbery').every(h => h.offense.desc.includes('ROBBERY'))).toBe(true);
    expect(searchCharges('459 burglary').length).toBeGreaterThan(0);
    expect(searchCharges('zzzz')).toEqual([]);
    expect(searchCharges('  ')).toEqual([]);
    expect(searchCharges('12022.53').length).toBe(0);
  });
});
