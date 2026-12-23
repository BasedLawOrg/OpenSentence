import { enhancementById } from '../data/enhancements';
import { offenseById } from '../data/openpc';
import type { CountResult, Result } from '../engine/calculate';
import { defOf } from '../engine/classify';
import { fmtTerm, isZero, upperAllowed } from '../engine/terms';
import type { Count, Mode, Scenario, Term } from '../engine/types';
import { triadFor } from '../ui/Charges';
import { chargeName, lifeSummary, lifeText, shortTerm } from '../ui/why';

export type Section = 'cover' | 'summary' | 'steps' | 'custody' | 'flags' | 'factors' | 'elements' | 'instructions' | 'punishment' | 'statutes';
export const SECTIONS: [Section, string][] = [
  ['cover', 'Cover page'], ['summary', 'Incarceration summary'], ['steps', 'Calculation steps with citations'], ['custody', 'Custody credits and release date'],
  ['flags', 'Flags (consequences)'], ['factors', 'Factors in aggravation and mitigation'], ['elements', 'Elements'], ['instructions', 'Jury instructions, full text'],
  ['punishment', 'Punishment text'], ['statutes', 'Statute text'],
];
/** The long texts start unticked. */
export const DEFAULT_SECTIONS: Section[] = ['cover', 'summary', 'steps', 'custody', 'flags', 'factors', 'elements'];
export interface ReportOptions { scenarioIds: string[]; sections: Section[]; benchNotes: boolean; cdcr: boolean }

export interface Row {
  key: string; n: string; section: string; desc: string; status: string; ps: string; run: string; term: string;
  terms: { low: string; mid: string; up: string } | null; choice: 'low' | 'mid' | 'up' | null; enhancement: boolean;
}
const RUN: Record<Mode, string> = { CS: 'CS', CC: 'CC', STAYED_654: '654', FULL_TERM_CS: 'Full CS' };
const STATUS: Record<Count['status'], string> = { convicted: 'Convicted', charged: 'Charged', dismissed: 'Dismissed' };
const E_STATUS = { imposed: 'Imposed', punishment_struck: 'Struck', dismissed: 'Dismissed', stayed: 'Stayed' } as const;
const PS: Partial<Record<CountResult['role'], string>> = { principal: 'P', subordinate: 'S' };

function countTermText(r: CountResult, result: Result): string {
  switch (r.role) {
    case 'principal': case 'subordinate': case 'full_term': return shortTerm(r.counted.base);
    case 'concurrent': return shortTerm(r.base);
    // The count's own life term is always listed before those of its enhancements.
    case 'indeterminate': { const l = result.indeterminate.find(x => x.countId === r.id); return l ? lifeText(l) : '—'; }
    case 'misdemeanor': return r.resolved.kind === 'misdemeanor' ? `${r.resolved.days}d` : '—';
    case 'stayed': return 'Stayed';
    case 'unresolved': return 'Needs input';
    case 'not_convicted': return '—';
  }
}

/** The incarceration table: each count, then its enhancements. The terms in the last column are what each line counts for. */
export function incarcerationRows(s: Scenario, result: Result): Row[] {
  return s.counts.flatMap((c): Row[] => {
    const r = result.counts.find(x => x.id === c.id)!, choice = r.resolved.kind === 'determinate' ? r.resolved.choice : null;
    const own: Row = {
      key: c.id, n: `${c.n}`, section: chargeName(c), desc: r.row.desc, status: STATUS[c.status], ps: PS[r.role] ?? '', run: c.status === 'convicted' ? RUN[c.mode] : '',
      term: countTermText(r, result), terms: choice ? triadFor(c, offenseById.get(c.offenseId)!) : null, choice, enhancement: false,
    };
    return [own, ...c.enhancements.map((e): Row => {
      const d = (e.stepDownTo && enhancementById.get(e.stepDownTo)) || defOf(e), o = offenseById.get(d.id)!, from = offenseById.get(e.catalogId)!, t = d.term;
      const counted = r.enhancementTerms.find(x => x.id === e.id), scheme = t.kind === 'alternativeScheme';
      return {
        key: e.id, n: '', section: `${o.code} ${o.section}`, desc: o.desc + (d.id === e.catalogId ? '' : ` (stepped down from ${from.section})`), status: E_STATUS[e.status], ps: '', run: '',
        term: counted ? (counted.life ? lifeText({ countId: c.id, label: '', kind: 'life', min: counted.life, cite: '', consecutive: true }) : shortTerm(counted.term)) : scheme && e.status === 'imposed' && r.felony && r.role === 'indeterminate' ? 'Sets the term' : '—',
        terms: t.kind === 'triad' ? { low: shortTerm({ months: t.low, days: 0 }), mid: shortTerm({ months: t.mid, days: 0 }), up: shortTerm({ months: t.up, days: 0 }) } : null,
        choice: t.kind === 'triad' ? (e.choice === 'up' && !upperAllowed(e.aggravatorBasis, s) ? 'mid' : e.choice ?? 'mid') : null, enhancement: true,
      };
    })];
  });
}

/** The blocks under the table, in the plan's order. The lines that are rare show only when used. */
export function totals(r: Result): [string, string, boolean?][] {
  const t = (x: Term) => fmtTerm(x), life = r.indeterminate.filter(l => l.kind === 'life'), n = (kind: string) => r.indeterminate.filter(l => l.kind === kind).length;
  const rare = (label: string, x: Term): [string, string][] => (isZero(x) ? [] : [[label, t(x)]]);
  return [
    ['Principal base term', t(r.principalBase)], ['Principal conduct enhancements', t(r.principalEnhancements)],
    ['Subordinate terms', t(r.subordinateBase)], ['Subordinate conduct enhancements', t(r.subordinateEnhancements)],
    ...rare('Full consecutive terms', r.fullTerm), ...rare('Enhancements on life counts', r.onLifeCounts),
    ['Status enhancements', t(r.statusEnhancements)], ['Aggregate term', t(r.determinate), true], ['Misdemeanor', `${r.misdemeanorDays} days`],
    ['Total indeterminate', lifeSummary(life) || '0'], ['Life without parole', `${n('lwop')}`], ['Death', `${n('death')}`],
  ];
}
