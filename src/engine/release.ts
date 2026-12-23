import { CDCR_CREDITS, type CdcrRate } from '../data/cdcrCredits';
import type { Tier } from './credits';
import { DateMath } from './dates';
import type { Log, Scenario, Term } from './types';

export interface Release { start: Date; termEnd: Date; termDays: number; rest: number; serve: number; conduct: number; excess: number; date: Date }
/** From no credit (latest) to the group's maximum rate (earliest). Never a midpoint. */
export interface CdcrProjection { start: Date; termEnd: Date; termDays: number; rest: number; excess: number; latest: Date; earliest: Date; violent: boolean; rate: CdcrRate; verified: string | null }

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

export function termSteps(log: Log, start: Date, termDays: number, presentence: number, rest: number): void {
  log.steps.push({ label: `Term in calendar days from ${DateMath.iso(start)}`, value: `${termDays} days`, cite: 'Calendar count', part: 'release' },
    { label: `Balance after ${presentence} days of presentence credit`, value: `${rest} days`, cite: 'PC 2900.5(a)', part: 'release' });
}

export function cdcrProjection(t: Term, presentence: number, violent: boolean, group: Scenario['release']['cdcrGroup'], start: Date, log: Log): CdcrProjection {
  const termEnd = DateMath.addYMD(start, 0, t.months, t.days), termDays = DateMath.diffDays(start, termEnd);
  const rest = Math.max(0, termDays - presentence);
  const g = CDCR_CREDITS.groups[group], r = violent ? g.violent : g.nonviolent, [num, den] = r.rate;
  const least = Math.ceil((rest * (den - num)) / den);
  if (!CDCR_CREDITS.verified) log.warnings.push({ code: 'cdcr-unverified', level: 'warn', text: 'The CDCR rates have not been checked against the current regulation yet.', cite: CDCR_CREDITS.cite });
  termSteps(log, start, termDays, presentence, rest);
  log.steps.push({ label: `CDCR projection (advisory): ${g.label}, ${violent ? 'violent' : 'nonviolent'}, ${r.percent} at most`, value: `${least} to ${rest} days after sentencing`, cite: `Cal. Const., art. I, § 32(a)(2); ${r.cite}`, part: 'release' });
  return { start, termEnd, termDays, rest, excess: Math.max(0, presentence - termDays), latest: DateMath.addDays(start, rest), earliest: DateMath.addDays(start, least), violent, rate: r, verified: CDCR_CREDITS.verified };
}
