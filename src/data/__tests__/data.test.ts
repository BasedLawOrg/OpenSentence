import { describe, expect, it } from 'vitest';
import type { Punishment } from '../../engine/types';
import { AGGRAVATING, LOW_TERM, MITIGATING, MIT_1385C } from '../factors';
import { ENHANCEMENTS, appliesTo, enhancementById } from '../enhancements';
import { OFFENSES, TEXT_PREFIX, offenseById, textKey } from '../openpc';
import { parsePunishment } from '../punishment';
import { UNPARSED_ALLOWLIST } from '../unparsed-allowlist';
import { INSTRUCTIONS, autoMatch, elementsOf, instructionByNum, searchInstructions, suggestFor } from '../calcrim';
import { CALCRIM_OVERRIDES } from '../calcrimMap';
import calcrim from '../generated/calcrim.json';
import texts from '../generated/texts.json';

const row = (id: string) => offenseById.get(id)!;
const parse = (id: string) => parsePunishment(row(id).sentence, row(id).severity as 'F' | 'M');

describe('punishment parser', () => {
  const rows = OFFENSES.filter(o => o.severity === 'F' || o.severity === 'M');
  it('parses every felony and misdemeanor row, or the row is allowlisted', () => {
    const bad = rows.filter(o => !parsePunishment(o.sentence, o.severity as 'F' | 'M') && !UNPARSED_ALLOWLIST[o.id]);
    expect(bad.map(o => `${o.id} ${o.code} ${o.section} "${o.sentence}"`)).toEqual([]);
  });
  it('has no stale allowlist entries', () => {
    expect(Object.keys(UNPARSED_ALLOWLIST).filter(id => !row(id) || parse(id))).toEqual([]);
  });
  it('agrees with Open P.C.\'s own maximum on every triad', () => {
    const maxOf = (p: Punishment): number | null =>
      p.kind === 'triad' ? p.up : p.kind === 'options' && p.options.every(x => x.p.kind === 'triad') ? Math.max(...p.options.map(x => maxOf(x.p)!)) : null;
    const off = rows.filter(o => {
      const p = parsePunishment(o.sentence, o.severity as 'F' | 'M');
      const m = p && maxOf(p);
      return m != null && o.expMax && m !== o.expMax.y * 12 + o.expMax.m;
    });
    expect(off.map(o => o.id)).toEqual([]);
  });
  it('orders every triad low < mid < up', () => {
    for (const o of rows) {
      const p = parsePunishment(o.sentence, o.severity as 'F' | 'M');
      if (p?.kind === 'triad') expect(p.low < p.mid && p.mid < p.up, o.id).toBe(true);
    }
  });
  it('reads each kind', () => {
    expect(parsePunishment('16 MO,2,3 YRS OR J', 'F')).toEqual({ kind: 'triad', low: 16, mid: 24, up: 36, jailAlt: true });
    expect(parsePunishment('8,12,18 MO', 'F')).toEqual({ kind: 'triad', low: 8, mid: 12, up: 18 });
    expect(parsePunishment('2,3,5 YRS OR F', 'F')).toEqual({ kind: 'triad', low: 24, mid: 36, up: 60, fineAlt: true });
    expect(parsePunishment('LIFE', 'F')).toEqual({ kind: 'indeterminate', minYears: 7 });
    expect(parsePunishment('25 YRS TO LIFE', 'F')).toEqual({ kind: 'indeterminate', minYears: 25 });
    expect(parsePunishment('1 YR 1 DA OR J', 'F')).toEqual({ kind: 'fixed', term: { months: 12, days: 1 }, jailAlt: true });
    expect(parse('pc-82')).toEqual({ kind: 'options', options: [
      { label: 'Second degree', p: { kind: 'triad', low: 24, mid: 36, up: 60 } },
      { label: 'First degree', p: { kind: 'triad', low: 36, mid: 48, up: 72 } }] });
    expect(parse('pc-3695')).toMatchObject({ kind: 'options', options: [{ p: { kind: 'triad' } }, { p: { kind: 'indeterminate', minYears: 15 } }] });
    expect(parsePunishment('SOMETHING NEW', 'F')).toBeNull();
    expect(parsePunishment('SOMETHING NEW', 'M')).toBeNull();
  });
  it('caps one-year misdemeanors at 364 days (PC 18.5(a))', () => {
    expect(parsePunishment('1-365 DA JAIL', 'M')).toEqual({ kind: 'misdemeanor', maxDays: 364, capped185: true });
    expect(parsePunishment('30-180 DA JAIL', 'M')).toEqual({ kind: 'misdemeanor', maxDays: 180 });
  });
});

describe('statute text keys', () => {
  it('maps codes only to prefixes that exist, and finds text wherever Open P.C. has it', () => {
    const present = new Set(Object.keys(texts).map(k => k.split('|')[0]));
    expect(Object.values(TEXT_PREFIX).filter(p => !present.has(p))).toEqual([]);
    expect([...present].filter(p => !Object.values(TEXT_PREFIX).includes(p))).toEqual([]);
    const missing = OFFENSES.filter(o => o.hasText && !(textKey(o)! in texts));
    expect(missing.map(o => o.id)).toEqual([]);
  });
});

describe('enhancement catalog', () => {
  it("carries the attorney's 2026-12-23 answers", () => {
    const e = (id: string) => enhancementById.get(id)!;
    expect(e('pc-enh-12022_c').prison).toBe('PC 12022(c)(2)');
    expect(e('pc-enh-186_22_b_1_A')).toMatchObject({ futureSerious: 'PC 1192.7(c)(28)' });
    expect(e('pc-enh-186_22_b_1_A').serious).toBeUndefined();
    expect(e('pc-enh-186_22_b_1_A').violent).toBeUndefined();
    expect(e('pc-enh-186_22_b_4').minimumGreaterOf).toBeTruthy();
    expect(e('pc-enh-12022_53_e_1').violent && e('pc-enh-12022_53_e_1').serious).toBeTruthy();
    expect(e('pc-enh-12022_3_a').violent).toBeUndefined();
    expect(e('pc-enh-12022_3_a').ifProved?.violent).toBe('PC 667.5(c)(8)');
    expect(e('pc-enh-12022_95').serious).toBeUndefined();
    expect(e('pc-enh-12022_95').ifProved?.serious).toBe('PC 1192.7(c)(8)');
    expect([e('pc-enh-667_51_a').scope, e('pc-enh-12022_1_b').scope]).toEqual(['status', 'status']);
    expect(ENHANCEMENTS.filter(x => x.needsReview).map(x => x.id)).toEqual([]);
  });
  it('has exactly one entry per Open P.C. enhancement row', () => {
    expect(ENHANCEMENTS.map(e => e.id).sort()).toEqual(OFFENSES.filter(o => o.severity === 'E').map(o => o.id).sort());
    expect(enhancementById.size).toBe(ENHANCEMENTS.length);
  });
  it('carries the same years as the Open P.C. string', () => {
    for (const e of ENHANCEMENTS) {
      const nums = [...row(e.id).sentence.matchAll(/\d+/g)].map(m => +m[0]);
      const t = e.term;
      const mine = t.kind === 'triad' ? [t.low / 12, t.mid / 12, t.up / 12] : t.kind === 'fixed' ? [t.months / 12]
        : t.kind === 'fixedIndeterminate' ? [t.minYears] : t.kind === 'perPrior' ? [t.months / 12]
        : t.kind === 'perVictim' ? [t.months / 12, t.max]
        : t.kind === 'tiers' && e.id !== 'pc-enh-12022_53_e_1' ? t.tiers.map(x => x.months! / 12) : null;
      if (mine) expect(mine, e.id).toEqual(nums);
    }
  });
  it('names a base offense that exists for every requirement', () => {
    const repealed = /^PC (262|288a)/;
    const known = new Set(OFFENSES.map(o => `${o.code} ${o.section}`));
    const bad = ENHANCEMENTS.flatMap(e => e.requires ?? []).filter(r => !repealed.test(r) &&
      ![...known].some(k => k === r || k.startsWith(r + '(') || r.startsWith(k + '(')));
    expect([...new Set(bad)]).toEqual([]);
  });
  it('checks base offenses by subdivision', () => {
    const w = enhancementById.get('hs-enh-11370_4_a')!, g = enhancementById.get('pc-enh-12022_53_b')!;
    expect(appliesTo(w, { code: 'HS', section: '11352(a)' })).toBe(true);
    expect(appliesTo(w, { code: 'HS', section: '11378' })).toBe(false);
    expect(appliesTo(g, { code: 'PC', section: '245(d)(1)' })).toBe(true);
    expect(appliesTo(g, { code: 'PC', section: '245(a)(2)' })).toBe(false);
    expect(appliesTo(enhancementById.get('pc-enh-12022_7_a')!, { code: 'PC', section: '245(a)(1)' })).toBe(true);
  });
});

describe('CALCRIM data', () => {
  it('contains every instruction in the edition\'s contents list, plus the supplement\'s additions', () => {
    const { count, contentsCount, contentsCheck } = calcrim.meta;
    expect(contentsCheck.listedNotFound).toEqual([]);
    expect(count).toBe(contentsCount + contentsCheck.foundNotListed.length);
    expect(INSTRUCTIONS.length).toBe(count);
    const supp = calcrim.meta.sources[1].numbers!;
    for (const n of contentsCheck.foundNotListed) expect(supp).toContain(n);
    for (const n of supp) expect(instructionByNum.get(n)!.source).toBe('2026-10-supp');
  });
  it('reads the elements of robbery', () => {
    const el = elementsOf(instructionByNum.get('1600')!);
    expect(el.map(e => e.n)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(el[4].connector).toBe('AND');
  });
  it('is free of publisher references and extraction debris', () => {
    const all = JSON.stringify(INSTRUCTIONS);
    for (const s of ['(Matthew Bender)', 'SECONDARY SOURCES', 'Reserved for Future Use', '\u0131', '\ufb01', '\ufb02']) expect(all.includes(s), s).toBe(false);
    for (const i of INSTRUCTIONS) {
      expect(i.text.length, i.num).toBeGreaterThan(80);
      expect(/CALCRIM No\. \d+ +[A-Z ]{12,}$/m.test(i.text), i.num).toBe(false);
    }
  });
  it('knows every number cited in the overrides, the catalog and the factors', () => {
    const cited = [
      ...Object.values(CALCRIM_OVERRIDES).flatMap(o => [...(o.only ?? []), ...(o.add ?? []), ...(o.remove ?? [])]),
      ...ENHANCEMENTS.flatMap(e => e.calcrim), ...AGGRAVATING.flatMap(f => f.calcrim ?? []),
    ];
    expect(cited.filter(n => !instructionByNum.has(n))).toEqual([]);
    expect(Object.keys(CALCRIM_OVERRIDES).filter(id => !offenseById.has(id))).toEqual([]);
  });
  it('links each enhancement to an instruction whose citations name it', () => {
    const generic = new Set(['3100', '3101', '3102', '3250']);
    for (const e of ENHANCEMENTS) for (const n of e.calcrim.filter(x => !generic.has(x))) {
      const i = instructionByNum.get(n)!, o = row(e.id);
      expect(i.title.includes(o.base), `${o.section} -> ${n} ${i.title}`).toBe(true);
    }
  });
  it('links aggravating factors to the 3224-3238 series', () => {
    for (const f of AGGRAVATING) if (f.calcrim) expect(instructionByNum.get(f.calcrim)!.title, f.id).toMatch(/^Aggravating Factor: /);
    const linked = AGGRAVATING.map(f => f.calcrim).filter(Boolean);
    expect(INSTRUCTIONS.filter(i => i.title.startsWith('Aggravating Factor')).map(i => i.num)).toEqual(linked);
  });
  it('matches the common charges', () => {
    const want: Record<string, string> = { 'PC 245(a)(1)': '875', 'PC 273.5(a)': '840', 'PC 422(a)': '1300', 'PC 496(a)': '1750', 'PC 261(a)(2)': '1000',
      'VC 10851(a)': '1820', 'PC 192(a)': '570', 'PC 215(a)': '1650', 'PC 187(a)': '520', 'PC 211': '1600', 'PC 207(a)': '1215', 'PC 243(d)': '925' };
    for (const [k, n] of Object.entries(want)) {
      const o = OFFENSES.find(x => x.severity === 'F' && `${x.code} ${x.section}` === k)!;
      expect(suggestFor(o).nums[0], k).toBe(n);
    }
    const dui = OFFENSES.find(o => o.code === 'VC' && o.section === '23152(a)' && o.severity === 'M')!;
    expect(suggestFor(dui).nums[0]).toBe('2110');
    expect(autoMatch({ code: 'ZZ', section: '1', base: '1' })).toEqual({ tier: 'none', nums: [] });
  });
});

describe('factor checklists', () => {
  it('has unique ids and complete lists', () => {
    const all = [...AGGRAVATING, ...MITIGATING, ...LOW_TERM, ...MIT_1385C];
    expect(new Set(all.map(f => f.id)).size).toBe(all.length);
    expect([AGGRAVATING.length, MITIGATING.length, LOW_TERM.length, MIT_1385C.length]).toEqual([19, 26, 3, 9]);
  });
});

describe('instruction search', () => {
  const nums = (q: string) => searchInstructions(q).map(h => h.i.num);
  it('finds by number, title, statute and text', () => {
    expect(nums('1600')[0]).toBe('1600');
    expect(nums('CALCRIM No. 1600')[0]).toBe('1600');
    expect(nums('robbery')).toContain('1600');
    expect(nums('§ 459')).toContain('1700');
    const hit = searchInstructions('abiding conviction').find(h => h.i.num === '220')!;
    expect(hit.snippet).toContain('abiding conviction');
    expect([nums(''), nums('zzzz')]).toEqual([[], []]);
  });
});
