import type { Case, Scenario } from '../engine/types';

/** 128 random bits. Not crypto.randomUUID, which browsers hide on pages they don't treat as secure. */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');

export function newScenario(name: string): Scenario {
  return {
    id: newId(), name, priorPc290: false, priors: [], counts: [],
    custody: { mode: 'dates', periods: [], days: [] },
    factors: { aggravating: [], mitigating: [], lowTerm: [], mit1385c: [], notes: '' },
    instructions: { extra: [] }, release: { cdcrGroup: 'A1', showProjection: false },
    updatedAt: new Date().toISOString(),
  };
}

export type CaseDetails = Pick<Case, 'last' | 'first' | 'middle' | 'caseNo' | 'status'>;
export function newCase(d: CaseDetails): Case {
  const s = newScenario('Scenario 1');
  return { ...d, id: newId(), createdAt: new Date().toISOString(), scenarios: [s], activeScenarioId: s.id };
}

export const caseName = (c: Pick<Case, 'last' | 'first' | 'middle'>) =>
  [c.last, [c.first, c.middle].filter(Boolean).join(' ')].filter(Boolean).join(', ') || 'Unnamed case';

/** Every word must match a name or the case number. */
export function searchCases(cases: Case[], query: string): Case[] {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  return cases
    .filter(c => { const hay = [c.last, c.first, c.middle, c.caseNo].join(' ').toLowerCase(); return words.every(w => hay.includes(w)); })
    .sort((a, b) => a.last.localeCompare(b.last) || a.first.localeCompare(b.first) || a.createdAt.localeCompare(b.createdAt));
}
