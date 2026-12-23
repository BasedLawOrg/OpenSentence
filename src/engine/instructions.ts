import { suggestFor } from '../data/calcrim';
import { offenseById } from '../data/openpc';
import { defOf, isAttempt } from './classify';
import { isMurder } from './terms';
import type { Count, Scenario } from './types';

/** CALCRIM numbers for one count: the automatic list, then the attorney's edits for that count only. */
export function instructionsForCount(c: Count): string[] {
  const o = offenseById.get(c.offenseId)!;
  const nums: string[] = [];
  if (isAttempt(c)) nums.push(...(isMurder(o) ? ['600', ...(c.attempt === 'murder_premeditated' ? ['601'] : [])] : ['460']));
  // Attempted murder has its own instruction, so the completed-murder ones aren't added.
  if (!(isAttempt(c) && isMurder(o))) nums.push(...suggestFor(o).nums);
  if (o.code === 'PC' && o.base === '182') nums.push('415');
  for (const e of c.enhancements) if (e.status !== 'dismissed') nums.push(...defOf(e).calcrim);
  return [...new Set([...nums.filter(n => !c.calcrim.removed.includes(n)), ...c.calcrim.added])];
}
/** Scenario-wide: prior-conviction instructions plus the attorney's picks. */
export const scenarioInstructions = (s: Scenario): string[] =>
  [...new Set([...(s.priors.some(p => p.isStrike || p.allege667a || p.allege6675a || p.allege6675b) ? ['3100', '3101'] : []), ...s.instructions.extra])];
