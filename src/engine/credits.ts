// Tier table ported from Open P.C. so both tools give the same numbers. The credit rules are below it.
import { DateMath } from './dates';
import type { CustodyPeriod, Log, Scenario } from './types';

/* Conduct-credit tiers. credit(a) = conduct days earned for a actual days,
   always in whole days (fractions are dropped). The label is the share of
   total credit that is conduct credit, matching the usual "half time" /
   "one-third time" shorthand; 15% is the exception (15% of actual days). */
export interface Tier { v: number; label: string; cite: string; credit: (a: number) => number; note: string }
export const TIERS: Tier[] = [
  { v:0,    label:'0%',  cite:'no conduct credit',
    credit: () => 0,
    note:'No conduct credit. Only actual days count (e.g., murder, PC 2933.2(c)).' },
  { v:0.15, label:'15%', cite:'PC 2933.1(c)',
    credit: a => Math.floor(a * 15 / 100),
    note:'Violent felony (PC 667.5(c)): conduct credit is 15% of actual days, rounded down. PC 2933.1(c); People v. Ramos (1996) 50 Cal.App.4th 810.' },
  { v:0.20, label:'20%', cite:'1 day per 4 actual',
    credit: a => Math.floor(a / 4),
    note:'1 day of credit for every 4 actual days, so credit is one-fifth of the total. The Three Strikes 20% limit (PC 667(c)(5)) does not reach presentence credit. People v. Thomas (1999) 21 Cal.4th 1122.' },
  { v:0.33, label:'33%', cite:'former PC 4019',
    credit: a => Math.floor(a / 4) * 2,
    note:'Former PC 4019: 2 days of credit for every 4 actual days. Governs most custody before Oct. 1, 2011.' },
  { v:0.50, label:'50%', cite:'PC 4019(f)',
    credit: a => Math.floor(a / 2) * 2,
    note:'Current PC 4019(f): 4 days deemed served for every 2 actual days, so an odd last day earns no conduct credit. Custody on or after Oct. 1, 2011.' }
];
export function tierFor(v: number): Tier { return TIERS.find(t => Math.abs(t.v - v) < 0.001) || TIERS[TIERS.length - 1]; }

// ---- Presentence credit (BUILD_PLAN.md 5.10).
export interface PresentenceCredit { actual: number; conduct: number; total: number; tier: Tier; rule: string; cite: string }

/** Days in one period, both ends counted. Null when a date is missing or reversed. */
export function periodDays(p: CustodyPeriod, today: Date): number | null {
  const a = DateMath.parse(p.from), b = p.to ? DateMath.parse(p.to) : today;
  return !a || !b || a > b ? null : DateMath.diffDays(a, b) + 1;
}

/** Actual days. Both ends count (PC 2900.5); an open period runs through today; overlaps are merged. */
export function actualDays(custody: Scenario['custody'], today: Date, log: Log, sentencing?: string): number {
  if (custody.mode === 'days') return custody.days.reduce((n, d) => n + (d > 0 ? Math.floor(d) : 0), 0);
  const warn = (code: string, text: string) => log.warnings.push({ code, level: 'warn', text, cite: 'PC 2900.5' });
  const spans: { a: Date; b: Date }[] = [];
  const day = DateMath.parse(sentencing);
  custody.periods.forEach((p, i) => {
    if (!p.from && !p.to) return;
    const a = DateMath.parse(p.from), b = p.to ? DateMath.parse(p.to) : today;
    if (!a || !b || a > b) warn('custody-dates', `Custody period ${i + 1} ${!a ? 'needs a start date' : p.to ? 'has a missing or reversed end date' : 'starts after today and has no end date'}, so it was left out.`);
    else {
      spans.push({ a, b });
      // The plan and Open P.C. count an open period through today, so a different sentencing date needs a closing date.
      if (day && !p.to && DateMath.diffDays(today, day)) warn('custody-open', `Custody period ${i + 1} has no end date, so it is counted through today, not through sentencing. Enter an end date to count to that day.`);
      else if (day && b > day) warn('custody-after', `Custody period ${i + 1} runs past the sentencing date. Presentence credit stops at sentencing.`);
    }
  });
  spans.sort((x, y) => x.a.getTime() - y.a.getTime());
  let days = 0, end: Date | null = null, overlap = false;
  for (const { a, b } of spans) {
    let from = a;
    if (end && a <= end) { overlap = true; from = DateMath.addDays(end, 1); }
    if (b >= from) days += DateMath.diffDays(from, b) + 1;
    if (!end || b > end) end = b;
  }
  if (overlap) warn('custody-overlap', 'Custody periods overlap. The shared days were counted once.');
  return days;
}

export function presentenceCredit(s: Scenario, k: { murder: boolean; violent: boolean }, today: Date, log: Log): PresentenceCredit {
  const actual = actualDays(s.custody, today, log, s.sentencingDate);
  let v: number, rule: string, cite: string;
  if (s.custody.rateOverride !== undefined) {
    [v, rule, cite] = [s.custody.rateOverride, 'Rate set by the attorney', 'Attorney override'];
    log.warnings.push({ code: 'rate-override', level: 'warn', text: 'The credit rate was set by hand, not by the conviction.' });
  } else if (k.murder) [v, rule, cite] = [0, 'A count is murder, even if stayed', 'PC 2933.2(c); People v. Duff (2010) 50 Cal.4th 787'];
  else if (k.violent) [v, rule, cite] = [0.15, 'A count is a violent felony, even if stayed', 'PC 2933.1(c); In re Pope (2010) 50 Cal.4th 777; People v. Ramos (1996) 50 Cal.App.4th 810'];
  else if (s.custody.preOct2011) [v, rule, cite] = [0.33, 'Custody before Oct. 1, 2011', 'Former PC 4019'];
  else [v, rule, cite] = [0.5, 'Standard rate', 'PC 4019(f)'];
  const tier = tierFor(v), conduct = tier.credit(actual);
  log.steps.push({ label: 'Actual custody', value: `${actual} days`, cite: 'PC 2900.5; People v. Culp (2002) 100 Cal.App.4th 1278', part: 'credits' },
    { label: `Conduct credit: ${rule}`, value: `${conduct} days (${tier.label})`, cite, part: 'credits' },
    { label: 'Presentence credit', value: `${actual + conduct} days`, cite: 'PC 2900.5', part: 'credits' });
  return { actual, conduct, total: actual + conduct, tier, rule, cite };
}
