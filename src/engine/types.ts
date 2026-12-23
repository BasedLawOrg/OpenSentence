// Phase 0 types only. The rest of the data model (BUILD_PLAN.md section 4) arrives with the engine in Phase 1.
export type Months = number;
/** days only from 1/3 or 1/2 remainders (1 month = 30 days for those), "1 year 1 day" terms, or misdemeanors */
export interface Term { months: number; days: number }

export type Punishment =
  | { kind: 'triad'; low: Months; mid: Months; up: Months; jailAlt?: boolean; fineAlt?: boolean }
  | { kind: 'indeterminate'; minYears: number }
  | { kind: 'lwop' }
  | { kind: 'death' }
  | { kind: 'options'; options: { label: string; p: Punishment }[] }
  | { kind: 'fixed'; term: Term; jailAlt?: boolean; fineAlt?: boolean }
  | { kind: 'misdemeanor'; maxDays: number; capped185?: boolean; fineAlt?: boolean }
  | { kind: 'manual'; raw: string };

export type TermChoice = 'low' | 'mid' | 'up';
