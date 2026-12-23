/** CDCR good-conduct rates, BUILD_PLAN.md 5.11. The rate is the share of the term covered by credit.
 *  `verified`: the day each rate was read in 15 CCR § 3043.2 (law.cornell.edu; last changed 2024-07-01, last amended in substance 2022-08-08).
 *  The regulation speaks of minimum custody and fire camp; the A1/A2/B/D1 names come from the plan. */
export interface CdcrRate { rate: [number, number]; percent: string; cite: string }
const rate = (n: number, d: number, percent: string, sub: string): CdcrRate => ({ rate: [n, d], percent, cite: `15 CCR § 3043.2${sub}` });
export const CDCR_CREDITS = {
  cite: 'Cal. Const., art. I, § 32(a)(2); 15 CCR § 3043.2',
  verified: '2026-12-23' as string | null,
  groups: {
    A1: { label: 'Standard (A1, A2, B, D1)', nonviolent: rate(1, 2, '50%', '(b)(3)(B), (b)(4)(A)'), violent: rate(1, 3, '33.3%', '(b)(2)(B)') },
    M: { label: 'Minimum custody (M)', nonviolent: rate(2, 3, '66.6%', '(b)(5)(A)-(B)'), violent: rate(1, 3, '33.3%', '(b)(2)(B)') },
    F: { label: 'Fire camp (F)', nonviolent: rate(2, 3, '66.6%', '(b)(5)(C)-(D)'), violent: rate(1, 2, '50%', '(b)(2)(C), (b)(4)(B)-(C)') },
  } as Record<'A1' | 'M' | 'F', { label: string; nonviolent: CdcrRate; violent: CdcrRate }>,
};
