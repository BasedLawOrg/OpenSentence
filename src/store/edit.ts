import type { EnhancementDef } from '../data/enhancements';
import type { Offense } from '../data/openpc';
import { parsePunishment } from '../data/punishment';
import { instructionsForCount } from '../engine/instructions';
import { defaultAttempt, isMurder } from '../engine/terms';
import type { Case, Count, EnhancementOnCount, Prior, ProofBasis, Punishment, Scenario } from '../engine/types';
import { newId } from './cases';

// Pure edits: each returns a new scenario or case.
const kinds = (p: Punishment | null): string[] => (!p ? [] : p.kind === 'options' ? p.options.flatMap(o => kinds(o.p)) : [p.kind]);
const LIFE = ['indeterminate', 'lwop', 'death'];

/** The attempt modes that fit a row (5.1). The first attempt listed is the default for "664/...". */
export function attemptModes(o: Offense): Count['attempt'][] {
  if (defaultAttempt(o) === 'builtin') return ['builtin'];
  if (o.severity === 'F' && isMurder(o)) return ['none', 'murder_unpremeditated', 'murder_premeditated'];
  const k = kinds(parsePunishment(o.sentence, o.severity === 'F' ? 'F' : 'M')), life = k.some(x => LIFE.includes(x));
  return ['none', ...(life && k.every(x => LIFE.includes(x)) ? [] : ['half' as const]), ...(life ? ['life_offense' as const] : [])];
}

export function newCount(o: Offense, attempt: boolean, n: number): Count {
  const modes = attemptModes(o);
  return {
    id: newId(), n, offenseId: o.id, attempt: attempt ? modes[1] ?? modes[0] : modes[0], reduced17b: false, conditionalProved: {}, choice: 'mid', upperBasis: 'none',
    lowTermFactors: false, mode: 'CS', status: 'convicted', prop36Exceptions: {}, enhancements: [], calcrim: { added: [], removed: [] },
  };
}
export const addCount = (s: Scenario, o: Offense, attempt = false): Scenario =>
  ({ ...s, counts: [...s.counts, newCount(o, attempt, Math.max(0, ...s.counts.map(c => c.n)) + 1)] });
export const patchCount = (s: Scenario, id: string, patch: Partial<Count>): Scenario => ({ ...s, counts: s.counts.map(c => (c.id === id ? { ...c, ...patch } : c)) });
/** Other counts keep their numbers, which come from the charging document. */
export const removeCount = (s: Scenario, id: string): Scenario =>
  ({ ...s, counts: s.counts.filter(c => c.id !== id), priors: s.priors.map(p => ({ ...p, romeroCountIds: p.romeroCountIds.filter(x => x !== id) })) });
/** One principal at most. null goes back to the automatic pick. */
export const setPrincipal = (s: Scenario, id: string | null): Scenario => ({ ...s, counts: s.counts.map(c => ({ ...c, principalOverride: c.id === id || undefined })) });

export const newEnhancement = (d: EnhancementDef): EnhancementOnCount => ({
  id: newId(), catalogId: d.id, status: 'imposed', ...(d.term.kind === 'triad' ? { choice: 'mid' as const } : {}), ...(d.term.kind === 'perVictim' ? { victims: 1 } : {}),
});
export const patchEnhancement = (s: Scenario, countId: string, id: string, patch: Partial<EnhancementOnCount>): Scenario =>
  ({ ...s, counts: s.counts.map(c => (c.id === countId ? { ...c, enhancements: c.enhancements.map(e => (e.id === id ? { ...e, ...patch } : e)) } : c)) });

export function addPrior(s: Scenario): Scenario {
  const used = new Set(s.priors.flatMap(p => [p.section, p.proceedingGroup]));
  let n = 1;
  while (used.has(`Prior ${n}`) || used.has(`Case ${n}`)) n++;
  // A strike is by definition a serious or violent felony (PC 667(d)(1)).
  const p: Prior = {
    id: newId(), section: `Prior ${n}`, isStrike: true, isSeriousOrViolent: true, isSuperStrike: false, juvenile: false, proceedingGroup: `Case ${n}`,
    allege667a: false, sb1393Dismissed: false, allege6675a: false, allege6675b: false, romeroCountIds: [], notEstablishedFor1170h: false,
  };
  return { ...s, priors: [...s.priors, p] };
}
export const patchPrior = (s: Scenario, id: string, patch: Partial<Prior>): Scenario => ({ ...s, priors: s.priors.map(p => (p.id === id ? { ...p, ...patch } : p)) });

const untouched = (p: Prior) => /^Prior \d+$/.test(p.section) && /^Case \d+$/.test(p.proceedingGroup) && !p.date && p.isStrike && !p.isSuperStrike && !p.juvenile
  && !p.allege667a && !p.allege6675a && !p.allege6675b && !p.romeroCountIds.length && !p.notEstablishedFor1170h;
/** The 0 / 1 / 2+ control. Going down removes only blank priors, never one the attorney filled in. */
export function setStrikeCount(s: Scenario, want: number): Scenario {
  const have = () => s.priors.filter(p => p.isStrike).length;
  while (have() < want) s = addPrior(s);
  while (have() > want) {
    const drop = s.priors.filter(untouched).at(-1);
    if (!drop) break;
    s = { ...s, priors: s.priors.filter(p => p !== drop) };
  }
  return s;
}

export function setRomero(s: Scenario, priorId: string, countIds: string[], on: boolean): Scenario {
  return { ...s, priors: s.priors.map(p => (p.id !== priorId ? p
    : { ...p, romeroCountIds: on ? [...new Set([...p.romeroCountIds, ...countIds])] : p.romeroCountIds.filter(x => !countIds.includes(x)) })) };
}
/** AB 518: the attorney picks the count to execute; the rest of the group is stayed. */
export const execute654 = (s: Scenario, group: string, countId: string): Scenario => ({ ...s, counts: s.counts.map(c =>
  (c.group654 !== group ? c : c.id !== countId ? { ...c, mode: 'STAYED_654' as const } : c.mode === 'STAYED_654' ? { ...c, mode: 'CS' as const } : c)) });

// ---- Factors.
export type FactorList = 'aggravating' | 'mitigating' | 'lowTerm' | 'mit1385c';
/** Unticking an aggravating factor also drops how it was proved. */
export function toggleFactor(s: Scenario, list: FactorList, id: string, on: boolean): Scenario {
  const proof = { ...s.factors.proof };
  if (!on && list === 'aggravating') delete proof[id];
  return { ...s, factors: { ...s.factors, proof, [list]: on ? [...new Set([...s.factors[list], id])] : s.factors[list].filter(x => x !== id) } };
}
export const setFactorProof = (s: Scenario, id: string, basis: ProofBasis): Scenario => ({ ...s, factors: { ...s.factors, proof: { ...s.factors.proof, [id]: basis } } });

// ---- Jury instructions. A null count means the whole case.
const suggested = (c: Count, num: string) => instructionsForCount({ ...c, calcrim: { added: [], removed: [] } }).includes(num);
export function addInstruction(s: Scenario, countId: string | null, num: string): Scenario {
  if (!countId) return { ...s, instructions: { extra: [...new Set([...s.instructions.extra, num])] } };
  return { ...s, counts: s.counts.map(c => (c.id !== countId ? c
    : { ...c, calcrim: { removed: c.calcrim.removed.filter(n => n !== num), added: suggested(c, num) ? c.calcrim.added : [...new Set([...c.calcrim.added, num])] } })) };
}
export function removeInstruction(s: Scenario, countId: string | null, num: string): Scenario {
  if (!countId) return { ...s, instructions: { extra: s.instructions.extra.filter(n => n !== num) } };
  return { ...s, counts: s.counts.map(c => (c.id !== countId ? c
    : { ...c, calcrim: { added: c.calcrim.added.filter(n => n !== num), removed: suggested(c, num) ? [...new Set([...c.calcrim.removed, num])] : c.calcrim.removed } })) };
}

// ---- Scenarios.
const stamp = (s: Scenario): Scenario => ({ ...s, updatedAt: new Date().toISOString() });
export const activeScenario = (c: Case) => c.scenarios.find(s => s.id === c.activeScenarioId) ?? c.scenarios[0];
export const putScenario = (c: Case, s: Scenario): Case => ({ ...c, scenarios: c.scenarios.map(x => (x.id === s.id ? stamp(s) : x)) });
export const addScenario = (c: Case, s: Scenario): Case => ({ ...c, scenarios: [...c.scenarios, s], activeScenarioId: s.id });
/** Nothing is shared between the copies, because every edit makes new objects. */
export const cloneScenario = (s: Scenario, name: string): Scenario => stamp({ ...structuredClone(s), id: newId(), name });
export function removeScenario(c: Case, id: string): Case {
  const scenarios = c.scenarios.filter(s => s.id !== id);
  if (!scenarios.length) return c;
  return { ...c, scenarios, activeScenarioId: c.activeScenarioId === id ? scenarios[0].id : c.activeScenarioId };
}
