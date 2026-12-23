import type { Result } from './calculate';
import { defOf } from './classify';
import { ageOn } from './terms';
import type { Scenario } from './types';

/** Step 5.12: consequences. Advisory only. */
export interface Flag { id: string; label: string; detail: string; cite: string; confirm?: boolean }

export function deriveFlags(s: Scenario, r: Omit<Result, 'flags' | 'steps' | 'warnings'>): Flag[] {
  const out: Flag[] = [];
  const convicted = r.counts.filter(c => c.role !== 'not_convicted' && c.felony), nums = (cs: typeof convicted) => `${cs.length > 1 ? 'Counts' : 'Count'} ${cs.map(c => c.n).join(', ')}`;
  const strikes = convicted.filter(c => c.classification.serious.length || c.classification.violent.length);
  if (strikes.length) out.push({ id: 'new-strike', label: 'New strike', detail: nums(strikes), cite: 'PC 667(d)(1)' });
  const later = convicted.filter(c => !strikes.includes(c) && s.counts.find(x => x.id === c.id)!.enhancements.some(e => (e.status === 'imposed' || e.status === 'punishment_struck') && defOf(e).futureSerious));
  if (later.length) out.push({ id: 'future-strike', label: 'New strike because of the gang finding', detail: `${nums(later)}. Not serious in this case, but it will be if the defendant reoffends.`,
    cite: 'PC 1192.7(c)(28); People v. Briceno (2004) 34 Cal.4th 451, 465', confirm: true });
  const reg = r.counts.filter(c => c.role !== 'not_convicted' && c.classification.sexReg);
  if (reg.length) out.push({ id: 'sex-registration', label: 'PC 290 registration', detail: nums(reg), cite: 'PC 290(c)' });
  const sup = convicted.filter(c => c.classification.superStrike), priorSup = s.priors.filter(p => p.isSuperStrike);
  if (sup.length || priorSup.length) out.push({ id: 'super-strike', label: 'Super-strike', cite: 'PC 667(e)(2)(C)(iv)',
    detail: [sup.length ? nums(sup) : '', priorSup.length ? `Prior: ${priorSup.map(p => p.section).join(', ')}` : ''].filter(Boolean).join('. ') });
  if (r.confinement.reasons.length) out.push({ id: 'confinement', label: { state_prison: 'State prison', county_jail_1170h: 'County jail under PC 1170(h)', county_jail_misdemeanor: 'County jail', none: '' }[r.confinement.place],
    detail: r.confinement.reasons.map(x => x.text).join('. '), cite: [...new Set(r.confinement.reasons.map(x => x.cite))].join('; ') });
  out.push({ id: 'credits', label: `Presentence credit: ${r.credits.tier.label}`, detail: r.credits.rule, cite: r.credits.cite });
  if (r.prop57) out.push({ id: 'prop57', label: r.prop57.eligible ? 'Prop 57: eligible' : 'Prop 57: not eligible', detail: r.prop57.reason, cite: r.prop57.cite, confirm: true });

  // Probation limits suggested by the findings.
  const found = s.counts.filter(c => c.status === 'convicted').flatMap(c => {
    const res = r.counts.find(x => x.id === c.id)!;
    return res.felony ? c.enhancements.filter(e => e.status === 'imposed' || e.status === 'punishment_struck').map(e => e.catalogId) : [];
  });
  const has = (re: RegExp) => found.some(id => re.test(id));
  const limit = (id: string, detail: string, cite: string) => out.push({ id, label: 'Probation may be barred or limited', detail, cite, confirm: true });
  if (has(/12022_53/)) limit('probation-12022.53', 'PC 12022.53 finding', 'PC 12022.53(g)');
  if (has(/12022_(5_|53|55)/)) limit('probation-firearm', 'Firearm use', 'PC 1203.06');
  if (has(/12022_b_1|12022_3_a/)) limit('probation-weapon', 'Use of a deadly weapon', 'PC 1203(e)(2)');
  if (has(/12022_(7|8|9)/)) limit('probation-gbi', 'Great bodily injury', 'PC 1203(e)(3)');

  for (const c of s.counts) {
    const age = c.status === 'convicted' ? ageOn(s.dob, c.offenseDate) : null;
    if (age !== null && age < 26 && !c.lowTermFactors) out.push({ id: `youth-${c.id}`, label: 'Consider the youth factor', detail: `Count ${c.n}: age ${age} at the offense. The low term is presumptive if youth contributed.`, cite: 'PC 1170(b)(6)(B); PC 1016.7(b)', confirm: true });
  }
  return out;
}
