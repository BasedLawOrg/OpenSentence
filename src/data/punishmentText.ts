import { textKey, type Offense } from './openpc';

/** Offenses whose punishment sits in a separate section, as Penal Code base sections. */
const SEPARATE: Record<string, string> = {
  187: '190', 192: '193', 203: '204', 207: '208', 211: '213', 261: '264', 459: '461', 460: '461', 470: '473', 487: '489', 518: '520',
};
/** Penal Code section that sets the punishment, when it isn't the offense section itself. */
export const punishmentSection = (o: Offense): string | null => (o.code === 'PC' && SEPARATE[o.base]) || null;

export interface StatuteText { key: string; title: string; text: string | null }
const title = (code: string, base: string) => `${code} § ${base}`;
/** Statute texts for a set of rows, once each. A null text means Open P.C. has none. */
export function statutesFor(rows: Offense[], texts: Record<string, string>): StatuteText[] {
  const out = new Map<string, StatuteText>();
  for (const o of rows) { const key = textKey(o) ?? `${o.code}|${o.base}`; if (!out.has(key)) out.set(key, { key, title: title(o.code, o.base), text: texts[key] ?? null }); }
  return [...out.values()];
}
export function punishmentTexts(rows: Offense[], attempt: boolean, texts: Record<string, string>): StatuteText[] {
  const sections = [...new Set([...rows.map(punishmentSection), attempt ? '664' : null].filter(x => x !== null))];
  return sections.map(b => ({ key: `PEN|${b}`, title: title('PC', b), text: texts[`PEN|${b}`] ?? null }));
}
