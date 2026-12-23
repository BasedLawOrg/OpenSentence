import { offenseById } from '../data/openpc';
import type { CountResult, LifeTerm, Result } from '../engine/calculate';
import { addTerms, compareTerms, fmtTerm, isZero } from '../engine/terms';
import type { Count, Step, StepPart, Term } from '../engine/types';

/** "664/PC 211" for an attempt. */
export const chargeName = (c: Count) => { const o = offenseById.get(c.offenseId)!; return `${c.attempt === 'none' || c.attempt === 'builtin' ? '' : '664/'}${o.code} ${o.section}`; };

/** "5y 4m", without the month count. */
export function shortTerm(t: Term): string {
  const y = Math.floor(t.months / 12), m = t.months % 12;
  return [y && `${y}y`, m && `${m}m`, t.days && `${t.days}d`].filter(Boolean).join(' ') || '0';
}
export const lifeText = (l: LifeTerm) => (l.kind === 'death' ? 'Death' : l.kind === 'lwop' ? 'Life without parole'
  : `${l.min!.months % 12 || l.min!.days ? shortTerm(l.min!) : l.min!.months / 12} to life`);
/** A long list of life terms reads as "2 × 25 to life". */
export function lifeSummary(ls: LifeTerm[]): string {
  const n = new Map<string, number>();
  for (const l of ls) { const t = lifeText(l) + (l.consecutive || ls.length === 1 ? '' : ' (concurrent)'); n.set(t, (n.get(t) ?? 0) + 1); }
  return [...n].map(([t, k]) => (k > 1 ? `${k} × ${t}` : t)).join(' + ');
}

export const PLACE = { state_prison: 'State prison', county_jail_1170h: 'County jail, PC 1170(h)', county_jail_misdemeanor: 'County jail', none: '—' } as const;
export const ROLE: Record<CountResult['role'], { badge: string; name: string }> = {
  principal: { badge: 'Principal', name: 'Principal term' }, subordinate: { badge: 'Subordinate', name: 'Subordinate term' }, full_term: { badge: 'Full term', name: 'Full consecutive term' },
  concurrent: { badge: 'Concurrent', name: 'Concurrent' }, stayed: { badge: 'PC 654', name: 'Stayed under PC 654' }, indeterminate: { badge: 'Life', name: 'Indeterminate term' },
  misdemeanor: { badge: 'Misdemeanor', name: 'Misdemeanor' }, unresolved: { badge: 'Needs input', name: 'Needs your input' }, not_convicted: { badge: 'Not counted', name: 'Not a conviction' },
};

/** The live term shown on a count's row. */
export function countTerm(r: CountResult, res: Result): string {
  switch (r.role) {
    case 'principal': case 'subordinate': case 'full_term': {
      const life = res.indeterminate.filter(l => l.countId === r.id);
      return [shortTerm(r.contributes), life.length && lifeSummary(life)].filter(Boolean).join(' + ');
    }
    case 'concurrent': {
      const life = res.indeterminate.filter(l => l.countId === r.id);
      return [shortTerm(addTerms(r.base, r.enhancements)), life.length && lifeSummary(life)].filter(Boolean).join(' + ');
    }
    case 'indeterminate': return [!isZero(r.contributes) && shortTerm(r.contributes), lifeSummary(res.indeterminate.filter(l => l.countId === r.id))].filter(Boolean).join(' + ');
    case 'misdemeanor': return r.resolved.kind === 'misdemeanor' ? `${r.resolved.days}d` : '—';
    case 'stayed': return 'Stayed';
    default: return '—';
  }
}

/** The parts of the consecutive total, for the bar. Empty when a longer concurrent term controls, because the parts don't make up that total. */
export function totalParts(r: Result): { id: string; days: number }[] {
  if (compareTerms(r.aggregate, r.determinate) !== 0) return [];
  const all: [string, Term][] = [['principal-base', r.principalBase], ['principal-enh', r.principalEnhancements], ['subordinate', r.subordinates],
    ['full', r.fullTerm], ['on-life', r.onLifeCounts], ['status', r.statusEnhancements]];
  return all.filter(([, t]) => !isZero(t)).map(([id, t]) => ({ id, days: t.months * 30 + t.days }));
}

export interface Line { id: string; label: string; value: string; steps: Step[]; strong?: boolean }

/** The summary card (plan section 6), each line with the steps behind it. */
export function summaryLines(r: Result): Line[] {
  const count = (ids: (string | null)[], ...parts: (StepPart | undefined)[]) => r.steps.filter(s => s.countId && ids.includes(s.countId) && parts.includes(s.part));
  const part = (...parts: StepPart[]) => r.steps.filter(s => s.part && parts.includes(s.part));
  const value = (t: Term) => fmtTerm(t);
  const p = r.principalId, subs = r.counts.filter(c => c.role === 'subordinate').map(c => c.id), life = r.indeterminate.map(l => l.countId);
  const misd = r.counts.filter(c => c.role === 'misdemeanor').map(c => c.id);
  const out: (Line | false)[] = [
    { id: 'principal-base', label: 'Principal base', value: p ? value(r.principalBase) : '—', steps: count([p], undefined, 'principal') },
    { id: 'principal-enh', label: 'Principal enhancements', value: value(r.principalEnhancements), steps: count([p], 'enhancement') },
    { id: 'subordinate', label: 'Subordinate terms', value: value(r.subordinates), steps: count(subs, undefined, 'enhancement', 'subordinate') },
    !isZero(r.fullTerm) && { id: 'full', label: 'Full consecutive terms', value: value(r.fullTerm), steps: [...count(r.counts.filter(c => c.role === 'full_term').map(c => c.id), undefined, 'enhancement', 'full_term')] },
    !isZero(r.onLifeCounts) && { id: 'on-life', label: 'Enhancements on life counts', value: value(r.onLifeCounts), steps: [...count(life, 'enhancement'), ...part('on_life')] },
    { id: 'status', label: 'Status enhancements', value: value(r.statusEnhancements), steps: part('status') },
    { id: 'aggregate', label: 'Aggregate determinate', value: value(r.determinate), strong: true, steps: part('principal', 'subordinate', 'full_term', 'on_life', 'status', 'total') },
    { id: 'misdemeanor', label: 'Misdemeanors', value: `${r.misdemeanorDays} days`, steps: [...count(misd, undefined), ...part('misdemeanor')] },
    { id: 'indeterminate', label: 'Indeterminate', value: lifeSummary(r.indeterminate) || '—', strong: life.length > 0, steps: count(life, undefined, 'enhancement') },
    { id: 'confinement', label: 'Place of confinement', value: PLACE[r.confinement.place], steps: part('confinement') },
    { id: 'prop57', label: 'Prop 57 (advisory)', value: r.prop57 ? (r.prop57.eligible ? 'Eligible' : 'Not eligible') : '—', steps: r.prop57 ? [{ label: 'Prop 57', value: r.prop57.reason, cite: r.prop57.cite }] : [] },
    { id: 'credits', label: 'Credits rule', value: r.credits.tier.label, steps: part('credits') },
  ];
  return out.filter(x => x !== false);
}
/** Says so when a count is waiting for input, because the total leaves it out. */
export function missingText(r: Result): string {
  const ns = r.counts.filter(c => c.role === 'unresolved').map(c => c.n);
  return !ns.length ? '' : `Count${ns.length > 1 ? 's' : ''} ${ns.join(', ')} ${ns.length > 1 ? 'need' : 'needs'} your input and ${ns.length > 1 ? 'are' : 'is'} not in this total.`;
}
/** "12y 4m + 25 to life" */
export const totalText = (r: Result) => [!isZero(r.determinate) && shortTerm(r.determinate), r.indeterminate.length > 0 && lifeSummary(r.indeterminate)].filter(Boolean).join(' + ')
  || (r.misdemeanorDays ? `${r.misdemeanorDays} days` : '0');
