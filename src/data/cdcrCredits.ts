/** CDCR good-conduct rates from BUILD_PLAN.md 5.11 (15 CCR § 3043.2). Not yet checked against the current
 *  regulation; Phase 4 does that and sets `verified`. The rate is the share of the term covered by credit. */
export const CDCR_CREDITS = {
  cite: 'Cal. Const., art. I, § 32(a)(2); 15 CCR § 3043.2',
  verified: null as string | null,
  groups: {
    A1: { label: 'A1/A2/B/D1 standard', nonviolent: [1, 2], violent: [1, 3] },
    M: { label: 'M minimum custody', nonviolent: [2, 3], violent: [1, 3] },
    F: { label: 'F fire camp', nonviolent: [2, 3], violent: [1, 2] },
  } as Record<'A1' | 'M' | 'F', { label: string; nonviolent: [number, number]; violent: [number, number] }>,
};
