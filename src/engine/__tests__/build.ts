// Made-up scenarios only (BUILD_PLAN.md section 0, rule 5).
import type { Count, EnhancementOnCount, Prior, Scenario } from '../types';

export const TODAY = new Date(2026, 5, 1);
export const enh = (catalogId: string, o: Partial<EnhancementOnCount> = {}): EnhancementOnCount => ({ id: catalogId, catalogId: `pc-enh-${catalogId}`, status: 'imposed', ...o });
export const count = (n: number, offenseId: string, o: Partial<Count> = {}): Count => ({
  id: `c${n}`, n, offenseId, attempt: 'none', reduced17b: false, conditionalProved: {}, choice: 'mid', upperBasis: 'none', lowTermFactors: false,
  mode: 'CS', status: 'convicted', prop36Exceptions: {}, enhancements: [], calcrim: { added: [], removed: [] }, ...o,
});
export const prior = (n: number, o: Partial<Prior> = {}): Prior => ({
  id: `p${n}`, section: 'PC 211', isStrike: true, isSeriousOrViolent: true, isSuperStrike: false, juvenile: false, proceedingGroup: `SYNTH-00${n}`,
  allege667a: false, sb1393Dismissed: false, allege6675a: false, allege6675b: false, romeroCountIds: [], notEstablishedFor1170h: false, ...o,
});
export const scenario = (counts: Count[], o: Partial<Scenario> = {}): Scenario => ({
  id: 'SYNTH-001', name: 'Jane Doe', priorPc290: false, priors: [], counts,
  custody: { mode: 'days', periods: [], days: [] },
  factors: { aggravating: [], mitigating: [], lowTerm: [], mit1385c: [], notes: '' },
  instructions: { extra: [] }, release: { cdcrGroup: 'A1', showProjection: false }, updatedAt: '2026-06-01', ...o,
});
/** Open P.C. row ids. */
export const ROW = {
  volManslaughter: 'pc-11', murder: 'pc-9', robbery2: 'pc-86', adw: 'pc-170', force: 'pc-168', burglary1: 'pc-264', burglary2: 'pc-268', receiving: 'pc-1138',
  minorGun: 'pc-3133', ccw: 'pc-2928', ammo: 'pc-2947', lewdForce: 'pc-2037', carjacking: 'pc-313', kidnap: 'pc-38', dissuade: 'pc-2549',
};
