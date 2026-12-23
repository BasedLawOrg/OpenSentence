// Tier table ported from Open P.C. so both tools give the same numbers. The credit rules arrive in Phase 1.

/* Conduct-credit tiers. credit(a) = conduct days earned for a actual days,
   always in whole days (fractions are dropped). The label is the share of
   total credit that is conduct credit, matching the usual "half time" /
   "one-third time" shorthand; 15% is the exception (15% of actual days). */
export interface Tier { v: number; label: string; cite: string; credit: (a: number) => number; note: string }
export const TIERS: Tier[] = [
  { v:0,    label:'0%',  cite:'no conduct credit',
    credit: () => 0,
    note:'No conduct credit. Only actual days count (e.g., murder, PC 2933.2(c)).' },
  { v:0.15, label:'15%', cite:'PC 2933.1(c)',
    credit: a => Math.floor(a * 15 / 100),
    note:'Violent felony (PC 667.5(c)): conduct credit is 15% of actual days, rounded down. PC 2933.1(c); People v. Ramos (1996) 50 Cal.App.4th 810.' },
  { v:0.20, label:'20%', cite:'1 day per 4 actual',
    credit: a => Math.floor(a / 4),
    note:'1 day of credit for every 4 actual days, so credit is one-fifth of the total. The Three Strikes 20% limit (PC 667(c)(5)) does not reach presentence credit. People v. Thomas (1999) 21 Cal.4th 1122.' },
  { v:0.33, label:'33%', cite:'former PC 4019',
    credit: a => Math.floor(a / 4) * 2,
    note:'Former PC 4019: 2 days of credit for every 4 actual days. Governs most custody before Oct. 1, 2011.' },
  { v:0.50, label:'50%', cite:'PC 4019(f)',
    credit: a => Math.floor(a / 2) * 2,
    note:'Current PC 4019(f): 4 days deemed served for every 2 actual days, so an odd last day earns no conduct credit. Custody on or after Oct. 1, 2011.' }
];
export function tierFor(v: number): Tier { return TIERS.find(t => Math.abs(t.v - v) < 0.001) || TIERS[TIERS.length - 1]; }
