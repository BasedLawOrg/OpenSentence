import { CDCR_CREDITS } from '../data/cdcrCredits';
import type { Tier } from './credits';
import { DateMath } from './dates';
import type { Log, Scenario, Term } from './types';

export interface Release { start: Date; termEnd: Date; termDays: number; rest: number; serve: number; conduct: number; excess: number; date: Date }
/** From no credit (latest) to the group's maximum rate (earliest). Never a midpoint. */
export interface CdcrProjection { latest: Date; earliest: Date; group: string; cite: string; verified: string | null }

/** Ported from Open P.C.'s computeRelease: the fewest actual days a with a + credit(a) >= the rest. */
export function computeRelease(t: Term, extraDays: number, presentence: number, tier: Tier, start: Date): Release {
  const termEnd = DateMath.addYMD(start, 0, t.months, t.days + extraDays);
  const termDays = DateMath.diffDays(start, termEnd), rest = termDays - presentence;
  if (rest <= 0) return { start, termEnd, termDays, rest: 0, serve: 0, conduct: 0, excess: -rest, date: start };
  let lo = 0, hi = rest;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (mid + tier.credit(mid) >= rest) hi = mid; else lo = mid + 1;
  }
  return { start, termEnd, termDays, rest, serve: lo, conduct: rest - lo, excess: 0, date: DateMath.addDays(start, lo) };
}

export function cdcrProjection(t: Term, presentence: number, violent: boolean, group: Scenario['release']['cdcrGroup'], start: Date, log: Log): CdcrProjection {
  const termDays = DateMath.diffDays(start, DateMath.addYMD(start, 0, t.months, t.days));
  const rest = Math.max(0, termDays - presentence);
  const g = CDCR_CREDITS.groups[group], [num, den] = violent ? g.violent : g.nonviolent;
  const least = Math.ceil((rest * (den - num)) / den);
  if (!CDCR_CREDITS.verified) log.warnings.push({ code: 'cdcr-unverified', level: 'warn', text: 'The CDCR rates have not been checked against the current regulation yet.', cite: CDCR_CREDITS.cite });
  log.steps.push({ label: 'CDCR projection (advisory)', value: `${least} to ${rest} days after sentencing`, cite: CDCR_CREDITS.cite, part: 'release' });
  return { latest: DateMath.addDays(start, rest), earliest: DateMath.addDays(start, least), group: g.label, cite: CDCR_CREDITS.cite, verified: CDCR_CREDITS.verified };
}
