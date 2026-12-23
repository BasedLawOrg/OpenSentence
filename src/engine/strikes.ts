import type { Count, Prior, Scenario } from './types';
import type { Classification } from './classify';

/** Step 5.4: strikes that still apply to this count after Romero (People v. Garcia (1999) 20 Cal.4th 490). */
export const effectiveStrikes = (s: Scenario, c: Count): Prior[] => s.priors.filter(p => p.isStrike && !p.romeroCountIds.includes(c.id));

/** True when a super-strike is the only thing bringing a life term, and Romero dismissed every one for this count. */
export function superStrikeOnlyDismissed(s: Scenario, c: Count, k: Classification): boolean {
  const x = c.prop36Exceptions, sup = s.priors.filter(p => p.isSuperStrike);
  return !k.serious.length && !k.violent.length && !x.drugQty && !x.sexOffense && !x.armedOrGbiIntent && sup.length > 0 && sup.every(p => p.romeroCountIds.includes(c.id));
}

/** Why two or more strikes bring a life term under Prop 36 (2012), or null for second-strike sentencing. */
export function thirdStrikeReason(s: Scenario, c: Count, k: Classification): { text: string; cite: string } | null {
  if (effectiveStrikes(s, c).length < 2) return null;
  if (k.serious.length || k.violent.length) return { text: 'The current offense is serious or violent', cite: 'PC 1170.12(c)(2)(A)' };
  const x = c.prop36Exceptions;
  if (x.drugQty) return { text: 'Drug-quantity exception', cite: 'PC 1170.12(c)(2)(C)(i)' };
  if (x.sexOffense) return { text: 'Sex-offense exception', cite: 'PC 1170.12(c)(2)(C)(ii)' };
  if (x.armedOrGbiIntent) return { text: 'Firearm, deadly weapon or GBI-intent exception', cite: 'PC 1170.12(c)(2)(C)(iii)' };
  if (s.priors.some(p => p.isSuperStrike)) return { text: 'A prior is a super-strike', cite: 'PC 1170.12(c)(2)(C)(iv)' };
  return null;
}
