import raw from './generated/calcrim.json';
import { CALCRIM_OVERRIDES } from './calcrimMap';
import type { Offense } from './openpc';

export interface Element { n: string; text: string; note?: string; connector?: 'AND' | 'OR' | 'AND/OR' }
export interface ElementList { kind: 'elements' | 'definition'; intro: string; items: Element[] }
export interface Instruction {
  num: string; title: string; source: '2026' | '2026-10-supp'; text: string; history: string;
  elementLists: ElementList[]; statutes: { code: string; section: string; from: 'title' | 'authority' }[];
  bench?: string; authority?: string; lesser?: string; related?: string; commentary?: string;
}
export const CALCRIM_META = raw.meta;
export const INSTRUCTIONS = raw.instructions as unknown as Instruction[];
export const instructionByNum = new Map(INSTRUCTIONS.map(i => [i.num, i]));

/** What the People must prove: the instruction's first "must prove" list. */
export const elementsOf = (i: Instruction): Element[] => i.elementLists.find(l => l.kind === 'elements')?.items ?? [];

// Only instructions that define an offense: not evidence, general homicide, special circumstances,
// enhancements, defenses or closing instructions.
const definesOffense = (i: Instruction) => {
  const n = parseInt(i.num, 10);
  return (n >= 400 && n < 3100) && !(n >= 500 && n < 520) && !(n >= 625 && n < 800) &&
    !/^(Defense|Affirmative Defense)|Defense to|Expert Testimony|^Defenses?:/.test(i.title);
};
// Cited in many titles only as building blocks (assault, battery).
const DEFINITIONAL = new Set(['PC 240', 'PC 242']);

type Hit = { i: Instruction; rank: number };
const byBase = new Map<string, Hit[]>();
for (const i of INSTRUCTIONS.filter(definesOffense)) {
  i.statutes.forEach((s, pos) => {
    const cite = `${s.code} ${s.section}`;
    if (DEFINITIONAL.has(cite) && i.statutes.length > 1) return;
    const key = `${s.code} ${s.section.split('(')[0]}`;
    byBase.set(key, [...(byBase.get(key) ?? []), { i, rank: (s.from === 'title' ? 0 : 100) + Math.min(pos, 99) }]);
  });
}

export type MatchTier = 'attorney' | 'exact' | 'related' | 'base' | 'none';

/** Automatic match only. An instruction whose title is about this section beats one that merely cites it
 *  (215(a) is Carjacking, 1650, not Kidnapping During Carjacking, 1204). Within those: exact citations,
 *  else the parent section, else child subdivisions, else siblings under the same base section. */
export function autoMatch(o: Pick<Offense, 'code' | 'section' | 'base'>): { tier: MatchTier; nums: string[] } {
  const hits = byBase.get(`${o.code} ${o.base}`) ?? [];
  const isPrimary = (i: Instruction) => {
    const first = i.statutes.find(s => !(DEFINITIONAL.has(`${s.code} ${s.section}`) && i.statutes.length > 1));
    return first?.from === 'title' && first.code === o.code && first.section.split('(')[0] === o.base;
  };
  const primary = hits.filter(h => isPrimary(h.i));
  const pick = (from: Hit[], test: (section: string) => boolean) => {
    const best = new Map<string, number>();
    for (const { i, rank } of from) {
      if (i.statutes.some(s => s.code === o.code && test(s.section))) best.set(i.num, Math.min(best.get(i.num) ?? Infinity, rank));
    }
    return [...best].sort((a, b) => a[1] - b[1] || parseInt(a[0], 10) - parseInt(b[0], 10)).map(([n]) => n);
  };
  const exact = (s: string) => s === o.section;
  const parent = (s: string) => o.section.startsWith(s + '(');
  const child = (s: string) => s.startsWith(o.section + '(');
  const sibling = (s: string) => s.split('(')[0] === o.base;
  for (const from of [primary, hits]) {
    const e = pick(from, exact);
    const a = e.length ? e : pick(from, parent);
    if (a.length) return { tier: from === primary ? 'exact' : 'related', nums: a };
    const c = pick(from, child);
    if (c.length) return { tier: 'related', nums: c };
  }
  const base = pick(primary.length ? primary : hits, sibling);
  return base.length ? { tier: 'base', nums: base } : { tier: 'none', nums: [] };
}

/** Suggested instructions for an offense row, with the attorney's overrides applied. */
export function suggestFor(o: Offense): { tier: MatchTier; nums: string[] } {
  const auto = autoMatch(o);
  const ov = CALCRIM_OVERRIDES[o.id];
  if (!ov) return auto;
  if (ov.only) return { tier: 'attorney', nums: ov.only };
  const nums = [...(ov.add ?? []), ...auto.nums.filter(n => !ov.add?.includes(n) && !ov.remove?.includes(n))];
  return { tier: 'attorney', nums };
}
