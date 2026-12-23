import { DateMath } from './dates';
import { offenseById, OFFENSES, type Offense } from '../data/openpc';
import { parsePunishment } from '../data/punishment';
import type { Count, Log, ProofBasis, Punishment, Scenario, Term, TermChoice } from './types';

// ---- Term arithmetic. 1 month = 30 days, but only for the leftovers of a fraction.
export const term = (months: number, days = 0): Term => ({ months, days });
export const ZERO: Term = { months: 0, days: 0 };
const inDays = (t: Term) => t.months * 30 + t.days;
const fromDays = (d: number): Term => ({ months: Math.floor(d / 30), days: d % 30 });
export const addTerms = (...ts: Term[]): Term => fromDays(ts.reduce((n, t) => n + inDays(t), 0));
/** t × num/den. A fraction of a day is dropped. */
export const scaleTerm = (t: Term, num: number, den = 1): Term => fromDays(Math.floor((inDays(t) * num) / den));
export const compareTerms = (a: Term, b: Term) => inDays(a) - inDays(b);
export const isZero = (t: Term) => inDays(t) === 0;
export function fmtTerm(t: Term): string {
  if (isZero(t)) return '0';
  const y = Math.floor(t.months / 12), m = t.months % 12;
  const long = [y && `${y}y`, m && `${m}m`, t.days && `${t.days}d`].filter(Boolean).join(' ');
  if (t.months < 12) return long;
  return `${t.months}m${t.days ? ` ${t.days}d` : ''} (${long})`;
}

// ---- Upper-term lock (PC 1170(b)(1)-(3), 1170.1(d)(2)).
/** A certified record proves only the bare fact of a prior conviction. No listed CRC 4.421(b) factor is
 *  that; it has to be entered under 4.421(c). */
const BARE_PRIOR_FACT = 'CRC 4.421(c)';
export function upperAllowed(basis: ProofBasis | undefined, s: Pick<Scenario, 'factors'>): boolean {
  if (basis === 'stipulated' || basis === 'jury' || basis === 'court_after_waiver') return true;
  return basis === 'certified_record_fact_of_conviction' && s.factors.aggravating.includes(BARE_PRIOR_FACT);
}
export const UPPER_CITE = 'PC 1170(b)(1)-(3); People v. Wiley (2025) 17 Cal.5th 1069';

// ---- Which row applies, after PC 17(b).
export const isAssault = (o: Offense) => o.code === 'PC' && ['220', '240', '241', '244.5', '245', '245.2', '245.3', '245.5', '4500', '4501'].includes(o.base);
export const isMurder = (o: Offense) => o.code === 'PC' && o.base === '187';
export const misdemeanorRows = (o: Offense) => OFFENSES.filter(x => x.severity === 'M' && x.code === o.code && x.section === o.section);
export const defaultAttempt = (o: Offense) => (/^ATT/.test(o.desc) ? 'builtin' : 'none') as Count['attempt'];

/** Attempted second-degree robbery has its own term: PC 213(b) applies "notwithstanding Section 664", so it isn't halved. */
export const isRobbery2 = (o: Offense, p: Punishment) => o.code === 'PC' && o.base === '211' && p.kind === 'triad' && p.up === 60;
export const ATTEMPTED_ROBBERY_2 = { kind: 'triad', low: 16, mid: 24, up: 36 } as const;

/** Attempts whose term comes from PC 664, not from the row's punishment. */
export const OWN_ATTEMPT_TERM: Count['attempt'][] = ['murder_unpremeditated', 'murder_premeditated', 'life_offense'];

export type Resolved =
  | { kind: 'determinate'; chosen: Term; middle: Term; choice: TermChoice | null; cite: string }
  | { kind: 'life'; min: Term; cite: string }
  | { kind: 'lwop' | 'death'; cite: string }
  | { kind: 'misdemeanor'; days: number; cite: string }
  | { kind: 'unresolved' };

/** Step 5.1: one count's punishment before strikes and enhancements. */
export function resolvePunishment(c: Count, s: Scenario, log: Log): { row: Offense; felony: boolean; resolved: Resolved } {
  const step = (label: string, value: string, cite: string) => log.steps.push({ label, value, cite, countId: c.id });
  const warn = (code: string, text: string, cite?: string) => log.warnings.push({ code, level: 'warn', text, cite, countId: c.id });
  let row = offenseById.get(c.offenseId);
  if (!row) throw new Error(`Unknown offense id: ${c.offenseId}`);
  const own = `${row.code} ${row.section}`;

  if (row.severity === 'I' || row.severity === 'E') {
    warn('not-a-count', `${own} is ${row.severity === 'I' ? 'an infraction' : 'an enhancement'}, so it adds nothing as a count.`);
    return { row, felony: false, resolved: { kind: 'unresolved' } };
  }

  let forced: Punishment | null = null;
  if (c.reduced17b && row.severity === 'F') {
    if (!row.wobbler) warn('17b-not-wobbler', `Open P.C. does not mark ${own} as a wobbler, so the 17(b) switch was ignored.`, 'PC 17(b)');
    else {
      const rows = misdemeanorRows(row);
      const pick = rows.find(r => r.id === c.misdemeanorRowId) ?? (rows.length === 1 ? rows[0] : undefined);
      if (pick) row = pick;
      else {
        forced = { kind: 'misdemeanor', maxDays: 364, capped185: true };
        warn(rows.length ? '17b-pick-row' : '17b-no-row', rows.length
          ? `${own} has ${rows.length} misdemeanor rows. Pick one; 364 days is used until you do.`
          : `Open P.C. has no misdemeanor row for ${own}. 364 days is used; check the statute.`, 'PC 18.5');
      }
      step('Reduced to a misdemeanor', own, 'PC 17(b)');
    }
  }
  const felony = row.severity === 'F' && !forced;
  let p = forced ?? parsePunishment(row.sentence, felony ? 'F' : 'M') ?? ({ kind: 'manual', raw: row.sentence } as Punishment);

  // Murder uses its own selector, never the row's string.
  if (felony && isMurder(row) && (c.attempt === 'none' || c.attempt === 'builtin')) {
    const cites = { '15L': 'PC 190(a)', '20L': 'PC 190(d)', '25L': 'PC 190(a), (b)', LWOP: 'PC 190.2; PC 190(c)', DEATH: 'PC 190.2' };
    if (!c.murderTerm) {
      warn('murder-term', 'Choose the murder term. Nothing is computed for this count until you do.', 'PC 190');
      return { row, felony, resolved: { kind: 'unresolved' } };
    }
    const cite = cites[c.murderTerm];
    step('Murder term', { '15L': '15 to life', '20L': '20 to life', '25L': '25 to life', LWOP: 'Life without parole', DEATH: 'Death' }[c.murderTerm], cite);
    if (c.murderTerm === 'LWOP' || c.murderTerm === 'DEATH') return { row, felony, resolved: { kind: c.murderTerm === 'LWOP' ? 'lwop' : 'death', cite } };
    return { row, felony, resolved: { kind: 'life', min: term(parseInt(c.murderTerm, 10) * 12), cite } };
  }

  if (p.kind === 'options') {
    const opt = p.options[c.optionIndex ?? 0];
    // An attempt with its own term under PC 664 doesn't depend on which punishment is picked.
    if ((c.optionIndex === undefined || !opt) && !OWN_ATTEMPT_TERM.includes(c.attempt)) warn('pick-option', `${own} has more than one punishment. "${p.options[0].label}" is used until you pick.`, own);
    p = (opt ?? p.options[0]).p;
  }

  const life = () => p.kind === 'indeterminate' || p.kind === 'lwop' || p.kind === 'death';
  let cite = own;
  let half = false;
  const mode = c.attempt;
  if (mode !== 'none' && mode !== 'builtin') {
    if (isAssault(row)) warn('attempted-assault', 'There is no crime of attempted assault in California. The term is still computed, for negotiated pleas.', 'In re James M. (1973) 9 Cal.3d 517, 519, 521-522');
    if (felony && (mode === 'murder_unpremeditated' || mode === 'murder_premeditated') !== isMurder(row))
      warn('attempt-mode', isMurder(row) ? 'Use one of the attempted murder modes for PC 187.' : `The attempted murder modes are for PC 187, not ${own}.`, 'PC 664(a)');
    if (!felony) {
      if (p.kind === 'misdemeanor') p = { ...p, maxDays: Math.floor(p.maxDays / 2) };
      cite = `${own}; PC 664(b)`;
      step('Attempted misdemeanor', 'Half the jail maximum', 'PC 664(b)');
    } else if (mode === 'murder_premeditated') {
      const min = c.protectedVictim ? 15 : 7;
      cite = c.protectedVictim ? 'PC 664(e), (f)' : 'PC 664(a); PC 3046';
      step('Attempted premeditated murder', c.protectedVictim ? '15 to life' : 'Life, 7-year minimum', cite);
      return { row, felony, resolved: { kind: 'life', min: term(min * 12), cite } };
    } else if (mode === 'murder_unpremeditated' || mode === 'life_offense' || life()) {
      if (mode === 'half') warn('attempt-life', `${own} carries life or death, so an attempt is 5, 7 or 9 years, not half.`, 'PC 664(a)');
      if (mode === 'life_offense' && !life()) warn('attempt-mode', `${own} does not carry life or death in Open P.C., so its attempt is normally half the term.`, 'PC 664(a)');
      p = { kind: 'triad', low: 60, mid: 84, up: 108 };
      cite = 'PC 664(a)';
    } else if (isRobbery2(row, p)) {
      p = ATTEMPTED_ROBBERY_2;
      cite = 'PC 213(b); PC 18(a); People v. Moody (2002) 96 Cal.App.4th 987';
      step('Attempted second-degree robbery', '16 months, 2 or 3 years', cite);
    } else {
      half = true;
      cite = `${own}; PC 664(a)`;
      step('Attempt', 'Half the completed term', 'PC 664(a)');
    }
  }
  const adjust = (t: Term) => (half ? scaleTerm(t, 1, 2) : t);

  switch (p.kind) {
    case 'triad': {
      let choice = c.choice;
      if (choice === 'up' && !upperAllowed(c.upperBasis, s)) {
        warn('upper-locked', 'The upper term is locked until its facts are stipulated, found by a jury, or found by the court after a waiver. The middle term is used.', UPPER_CITE);
        choice = 'mid';
      }
      if (c.lowTermFactors && choice !== 'low')
        log.warnings.push({ code: 'low-presumptive', level: 'info', countId: c.id, cite: 'PC 1170(b)(6); People v. Hilburn (2023) 93 Cal.App.5th 189',
          text: 'The low term is presumptive. A higher term needs a finding that the low term would be contrary to the interests of justice.' });
      const chosen = adjust(term(p[choice])), middle = adjust(term(p.mid));
      step(`${{ low: 'Low', mid: 'Middle', up: 'Upper' }[choice]} term`, fmtTerm(chosen), cite);
      return { row, felony, resolved: { kind: 'determinate', chosen, middle, choice, cite } };
    }
    case 'fixed': {
      const t = adjust(p.term);
      step('Fixed term', fmtTerm(t), cite);
      return { row, felony, resolved: { kind: 'determinate', chosen: t, middle: t, choice: null, cite } };
    }
    case 'indeterminate':
      step('Life term', `${p.minYears} years to life`, p.minYears === 7 ? `${cite}; PC 3046` : cite);
      return { row, felony, resolved: { kind: 'life', min: term(p.minYears * 12), cite } };
    case 'lwop': case 'death':
      step('Punishment', p.kind === 'lwop' ? 'Life without parole' : 'Death', cite);
      return { row, felony, resolved: { kind: p.kind, cite } };
    case 'misdemeanor': {
      const days = Math.min(c.misdemeanorDays ?? p.maxDays, p.maxDays);
      if ((c.misdemeanorDays ?? 0) > p.maxDays) warn('over-maximum', `The maximum is ${p.maxDays} days, so ${p.maxDays} is used.`, cite);
      const c2 = p.capped185 ? `${cite}; PC 18.5(a)` : cite;
      step('Misdemeanor term', `${days} days`, c2);
      return { row, felony, resolved: { kind: 'misdemeanor', days, cite: c2 } };
    }
    default: {
      if (!c.manualTerm) {
        warn('enter-term', `Enter the term for ${own}: Open P.C. lists "${row.sentence || 'no punishment'}". Nothing is computed until you do.`, own);
        return { row, felony, resolved: { kind: 'unresolved' } };
      }
      const t = adjust(c.manualTerm);
      step('Term entered by the attorney', fmtTerm(t), cite);
      return { row, felony, resolved: felony ? { kind: 'determinate', chosen: t, middle: t, choice: null, cite } : { kind: 'misdemeanor', days: inDays(t), cite } };
    }
  }
}

/** Age on a date, or null when either date is missing. */
export function ageOn(dob?: string, on?: string): number | null {
  const a = DateMath.parse(dob), b = DateMath.parse(on);
  if (!a || !b) return null;
  return b.getFullYear() - a.getFullYear() - (b.getMonth() < a.getMonth() || (b.getMonth() === a.getMonth() && b.getDate() < a.getDate()) ? 1 : 0);
}
