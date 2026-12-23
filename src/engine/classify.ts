import { enhancementById, type EnhancementDef } from '../data/enhancements';
import type { Offense, YNC } from '../data/openpc';
import type { Count, EnhancementOnCount } from './types';
import { isAssault, isMurder } from './terms';

export interface Reason { text: string; cite: string; gangFinding?: boolean; stayed?: boolean }
export interface Classification { serious: Reason[]; violent: Reason[]; sexReg: boolean; superStrike: boolean }

export const defOf = (e: EnhancementOnCount): EnhancementDef => {
  const d = enhancementById.get(e.catalogId);
  if (!d) throw new Error(`Unknown enhancement id: ${e.catalogId}`);
  return d;
};
const isGang = (d: EnhancementDef) => d.id.startsWith('pc-enh-186_22');
const flagOn = (f: YNC, proved?: boolean) => f === 'Y' || (f === 'C' && !!proved);
export const isAttempt = (c: Count) => c.attempt !== 'none' && c.attempt !== 'builtin';

/** PC 12022.7(g): no GBI enhancement on a completed homicide or arson. Attempts are allowed (Ackerman). */
export function isBlocked(d: EnhancementDef, row: Offense, c: Count): boolean {
  return d.id.startsWith('pc-enh-12022_7_') && !isAttempt(c) && row.code === 'PC' && ['187', '191.5', '192', '192.5', '451', '452'].includes(row.base);
}

/** Step 5.3. A punishment-struck or stayed finding still classifies the count; a dismissed one doesn't. */
export function classify(c: Count, row: Offense, felony: boolean): Classification {
  const out: Classification = { serious: [], violent: [], sexReg: flagOn(row.sexReg, c.conditionalProved.sexReg), superStrike: false };
  if (!felony) return out;
  const attempted = isAttempt(c), attMurder = attempted && isMurder(row);
  const serious = flagOn(row.serious, c.conditionalProved.serious), violent = flagOn(row.violent, c.conditionalProved.violent);
  const note = (k: string, fallback: string) => row.notes[k] ?? fallback;
  if (attMurder) {
    out.serious.push({ text: 'Attempted murder', cite: 'PC 1192.7(c)(9)' });
    out.violent.push({ text: 'Attempted murder', cite: 'PC 667.5(c)(12)' });
  } else if (attempted) {
    if (serious && !isAssault(row)) out.serious.push({ text: 'Attempt to commit a serious felony', cite: 'PC 1192.7(c)(39)' });
  } else {
    if (serious) out.serious.push({ text: note('serious', row.desc), cite: 'PC 1192.7(c)' });
    if (violent) out.violent.push({ text: note('violent', row.desc), cite: 'PC 667.5(c)' });
  }
  out.superStrike = row.superStrike === 'Y' && (!attempted || attMurder);

  for (const e of c.enhancements) {
    if (e.status === 'dismissed') continue;
    const d = defOf(e);
    if (isBlocked(d, row, c)) continue;
    const gangFinding = isGang(d) || undefined;
    const p = e.factProved && (!d.ifProved?.requires || d.ifProved.requires.some(r => `${row.code} ${row.section}` === r || `${row.code} ${row.section}`.startsWith(r + '('))) ? d.ifProved : undefined;
    for (const k of ['serious', 'violent'] as const) {
      const cite = d[k] ?? p?.[k];
      if (cite) out[k].push({ text: d[k] ? 'Enhancement finding' : p!.label, cite, gangFinding, stayed: e.status === 'stayed' || undefined });
    }
  }
  return out;
}
