// Data model (BUILD_PLAN.md section 4), plus the fields in OPEN_QUESTIONS.md section B.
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
export type Mode = 'CS' | 'CC' | 'STAYED_654' | 'FULL_TERM_CS';
export type AttemptMode = 'none' | 'half' | 'murder_unpremeditated' | 'murder_premeditated' | 'life_offense' | 'builtin';
export type ProofBasis = 'none' | 'stipulated' | 'jury' | 'court_after_waiver' | 'certified_record_fact_of_conviction';

export interface EnhancementOnCount {
  id: string;
  catalogId: string;
  choice?: TermChoice;
  /** Index into the catalog entry's tiers. */
  tier?: number;
  victims?: number;
  /** PC 1385(b)(1): striking only the punishment keeps the finding; dismissing doesn't. */
  status: 'imposed' | 'punishment_struck' | 'dismissed' | 'stayed';
  /** Catalog id of a lesser firearm enhancement (Tirado, McDavid). */
  stepDownTo?: string;
  aggravatorBasis?: ProofBasis;
  /** The catalog entry's `ifProved` box. */
  factProved?: boolean;
}

export interface Count {
  id: string;
  n: number;
  offenseId: string;
  optionIndex?: number;
  murderTerm?: '15L' | '20L' | '25L' | 'LWOP' | 'DEATH';
  /** For rows whose punishment the attorney enters. */
  manualTerm?: Term;
  attempt: AttemptMode;
  /** PC 664(e)/(f): peace officer, firefighter or custodial officer victim. */
  protectedVictim?: boolean;
  reduced17b: boolean;
  /** The misdemeanor row to use when a wobbler has several. */
  misdemeanorRowId?: string;
  /** Misdemeanor days, when less than the maximum. */
  misdemeanorDays?: number;
  conditionalProved: { serious?: boolean; violent?: boolean; sexReg?: boolean };
  choice: TermChoice;
  upperBasis: ProofBasis;
  lowTermFactors: boolean;
  offenseDate?: string;
  mode: Mode;
  /** PC 667(c)(6)-(7): different occasion and different operative facts. */
  mandatoryConsecutive?: boolean;
  fullTermReason?: '667.6(c)' | '667.6(d)' | '1170.1(c)' | '1170.15';
  group654?: string;
  status: 'convicted' | 'charged' | 'dismissed';
  prop36Exceptions: { drugQty?: boolean; sexOffense?: boolean; armedOrGbiIntent?: boolean };
  principalOverride?: boolean;
  enhancements: EnhancementOnCount[];
  calcrim: { added: string[]; removed: string[] };
  notes?: string;
}

export interface Prior {
  id: string;
  section: string;
  date?: string;
  isStrike: boolean;
  isSeriousOrViolent: boolean;
  isSuperStrike: boolean;
  juvenile: boolean;
  proceedingGroup: string;
  allege667a: boolean;
  sb1393Dismissed: boolean;
  allege6675a: boolean;
  allege6675b: boolean;
  romeroCountIds: string[];
  notEstablishedFor1170h: boolean;
}

/** Both days count; no end date means still in custody. */
export interface CustodyPeriod { from: string; to?: string }
export interface Scenario {
  id: string;
  name: string;
  sentencingDate?: string;
  dob?: string;
  priorPc290: boolean;
  /** PC 186.11 finding. Open P.C. has no row for it. */
  finding186_11?: boolean;
  priors: Prior[];
  counts: Count[];
  custody: { mode: 'dates' | 'days'; periods: CustodyPeriod[]; days: number[]; preOct2011?: boolean; rateOverride?: number };
  factors: { aggravating: string[]; mitigating: string[]; lowTerm: string[]; mit1385c: string[]; notes: string; proof?: Record<string, ProofBasis> };
  instructions: { extra: string[] };
  release: { cdcrGroup: 'A1' | 'M' | 'F'; showProjection: boolean };
  /** PC 1170(h)(5): the part of a county jail term served on mandatory supervision. */
  mandatorySupervision?: Term;
  updatedAt: string;
}
export interface Case {
  id: string; last: string; first: string; middle?: string; caseNo?: string;
  status: 'Open' | 'Closed'; createdAt: string; scenarios: Scenario[]; activeScenarioId: string;
}

/** One audit line. Every number shown comes from one of these. */
export interface Step { label: string; value: string; cite: string; countId?: string; part?: StepPart }
/** Which summary line a step explains. A count step with no part explains that count's own base term. */
export type StepPart = 'enhancement' | 'principal' | 'subordinate' | 'full_term' | 'on_life' | 'status' | 'total' | 'misdemeanor' | 'confinement' | 'credits' | 'release';
/** 'block' means the item was left out of the math. 'warn' and 'info' never change a number. */
export interface Warning { code: string; level: 'info' | 'warn' | 'block'; text: string; cite?: string; countId?: string }
export interface Log { steps: Step[]; warnings: Warning[] }
