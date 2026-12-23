import { describe, expect, it } from 'vitest';
import { ALIASES } from '../aliases';
import { offenseById, OFFENSES } from '../openpc';
import { noRowText, searchCharges } from '../search';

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

describe('sections cited one way and listed another', () => {
  const ids = (q: string) => searchCharges(q).map(h => h.offense.id);
  it('finds robbery by its degree and punishment sections', () => {
    for (const q of ['212.5(c)', 'PC212.5(c)', 'pc 212.5c', '213(a)(2)']) expect(ids(q), q).toEqual(['pc-86']);
    expect(ids('212.5(a)')).toEqual(['pc-85', 'pc-88']);
    // Labor Code 212 is a real section, so it is still listed, after robbery.
    for (const q of ['212', '212.5', 'pc 212']) expect(ids(q).slice(0, 3), q).toEqual(['pc-85', 'pc-86', 'pc-88']);
    expect(ids('212')).toContain('lc-512');
    expect(searchCharges('664/212.5(c)')[0]).toMatchObject({ attempt: true, offense: { id: 'pc-86' }, note: 'second-degree robbery' });
    expect(searchCharges('213(b)')[0].attempt).toBe(true);
  });
  it('has a real row behind every alias, and no alias for a section that has its own rows', () => {
    for (const al of ALIASES) {
      for (const to of al.to) if (to.includes('-')) expect(offenseById.get(to), to).toBeDefined();
      const hits = searchCharges(`${al.code} ${al.from}`);
      expect(hits.some(h => h.note === al.note), al.from).toBe(true);
      if (al.from !== '288a') expect(OFFENSES.some(o => o.code === al.code && 'FM'.includes(o.severity) && o.section.toLowerCase().replace(/[^a-z0-9.]/g, '') === al.from), al.from).toBe(false);
    }
  });
  it('carries the typed subdivision across a renumbering', () => {
    expect(cites('12021(a)(1)', 9)).toEqual(['PC 29800(a)(1) F']);
    expect(cites('12025(a)(2)', 9)).toEqual(['PC 25400(a)(2) F', 'PC 25400(a)(2) M']);
    expect(cites('288a(c)(2)(A)', 9)).toEqual(['PC 287(c)(2)(A) F']);
    expect(searchCharges('288(a)').some(h => h.offense.base === '287')).toBe(false);
  });
  it('falls back to the closest section, or the right code, and says so', () => {
    expect(ids('25850(c)(6)').sort()).toEqual(['pc-2908', 'pc-3021']);
    expect(searchCharges('211(a)')[0]).toMatchObject({ offense: { base: '211' }, note: 'closest match, so check the term' });
    expect(searchCharges('PC 2800.2')[0]).toMatchObject({ offense: { code: 'VC' }, note: 'listed under VC' });
  });
  it('explains instead of offering a row with the wrong term', () => {
    for (const q of ['208(b)', '264(c)(1)', 'VC 20001(b)(2)', '23566', '191.5(d)', 'PC 1170.12', '667(b)', '664']) {
      expect(noRowText(q), q).toBeTruthy();
      expect(searchCharges(q).filter(h => h.note), q).toEqual([]);
    }
    for (const q of ['186.22(b)(1)(C)', '12022.1', '12022.53(d)', '667(a)(1)']) expect(searchCharges(q), q).toEqual([]);
  });
});
