import type { Months } from '../engine/types';
import type { Offense } from './openpc';

/** One entry per Open P.C. "E" row, written from the row's notes and the statute text (BUILD_PLAN.md 2.4). */
export interface Tier { label: string; months?: Months; minYears?: number; lwop?: boolean }
export type EnhancementTerm =
  | { kind: 'triad'; low: Months; mid: Months; up: Months }
  | { kind: 'fixed'; months: Months }
  | { kind: 'fixedIndeterminate'; minYears: number }
  /** The attorney picks a tier. Not a triad, so SB 567 doesn't apply. */
  | { kind: 'tiers'; tiers: Tier[] }
  | { kind: 'perVictim'; months: Months; max: number }
  | { kind: 'perPrior'; months: Months }
  /** Replaces the base term. handledBy 'strikes' means the strikes engine computes it (5.4). */
  | { kind: 'alternativeScheme'; tiers: Tier[]; handledBy?: 'strikes' };

export interface EnhancementDef {
  id: string;
  term: EnhancementTerm;
  scope: 'conduct' | 'status';
  stacking?: 'weapon' | 'gbi';
  /** Citation, when the finding itself makes the count serious (PC 1192.7(c)) or violent (PC 667.5(c)). */
  serious?: string;
  violent?: string;
  /** A checkbox fact. The count gets this status only when it is ticked. */
  ifProved?: { label: string; serious?: string; violent?: string; requires?: string[] };
  /** The serious status can't be used to meet another gang term's requiresClass on the same count. */
  noBootstrap?: true;
  /** Indeterminate minimum is the greater of the tier and the determinate term with its enhancements. */
  minimumGreaterOf?: string;
  /** Always shown when the enhancement is used. */
  note?: string;
  /** Offenses it can attach to, as "CODE section"; a listed section covers its subdivisions. */
  requires?: string[];
  requiresClass?: 'serious' | 'violent';
  /** Shown with the base-offense warning when the list alone doesn't settle it. */
  requiresNote?: string;
  /** Citation, when the finding sends the count to state prison despite PC 1170(h). */
  prison?: string;
  calcrim: string[];
  needsReview?: string;
}

const yrs = (n: number) => n * 12;
const triad = (a: number, b: number, c: number): EnhancementTerm => ({ kind: 'triad', low: yrs(a), mid: yrs(b), up: yrs(c) });
const fixed = (n: number): EnhancementTerm => ({ kind: 'fixed', months: yrs(n) });
const tiers = (list: [string, number][]): EnhancementTerm => ({ kind: 'tiers', tiers: list.map(([label, y]) => ({ label, months: yrs(y) })) });

const GBI = { stacking: 'gbi', scope: 'conduct', serious: 'PC 1192.7(c)(8)', violent: 'PC 667.5(c)(8)' } as const;
const GUN_USE = { stacking: 'weapon', scope: 'conduct', serious: 'PC 1192.7(c)(8)', violent: 'PC 667.5(c)(8)' } as const;
const GUN_53 = { stacking: 'weapon', scope: 'conduct', serious: 'PC 1192.7(c)(40)', violent: 'PC 667.5(c)(22)' } as const;

const LIST_53A = ['PC 187', 'PC 203', 'PC 205', 'PC 207', 'PC 209', 'PC 209.5', 'PC 211', 'PC 215', 'PC 220', 'PC 245(d)', 'PC 261', 'PC 262',
  'PC 264.1', 'PC 286', 'PC 287', 'PC 288a', 'PC 288', 'PC 288.5', 'PC 289', 'PC 4500', 'PC 4501', 'PC 4503'];
const NOTE_53A = 'Also applies to any felony punishable by death or life, and to attempts at a listed crime other than an assault (PC 12022.53(a)(17), (18)).';
const LIST_6679C = ['PC 203', 'PC 205', 'PC 207', 'PC 209', 'PC 209.5', 'PC 211', 'PC 215', 'PC 261(a)(2)', 'PC 261(a)(6)', 'PC 262(a)(1)', 'PC 262(a)(4)',
  'PC 264.1', 'PC 286(c)(2)', 'PC 286(c)(3)', 'PC 286(d)', 'PC 287(c)(2)', 'PC 287(c)(3)', 'PC 287(d)', 'PC 288a(c)(2)', 'PC 288a(c)(3)', 'PC 288a(d)',
  'PC 289(a)', 'PC 459', 'PC 460(a)'];
const LIST_66761C = [...LIST_6679C.filter(s => !/^PC (203|205|207|209|209\.5|211|215|459|460\(a\))$/.test(s)), 'PC 288(a)', 'PC 288(b)', 'PC 288.5'];
const LIST_120223 = ['PC 220', 'PC 261', 'PC 262', 'PC 264.1', 'PC 286', 'PC 287', 'PC 288a', 'PC 288', 'PC 289'];
const GANG_REVIEW = 'The attorney decided that this finding makes the count serious under PC 1192.7(c)(28), but cannot by itself trigger the (b)(1)(B) term. That relies on People v. Briceno (2004) 34 Cal.4th 451, which has not been verified yet.';
const GANG_VIOLENT = { label: 'Extortion or witness threat that would be a felony violation of PC 186.22', violent: 'PC 667.5(c)(19), (20)', requires: ['PC 518', 'PC 136.1'] };

export const ENHANCEMENTS: EnhancementDef[] = [
  // Weapons
  { id: 'pc-enh-12022_a_1', term: fixed(1), scope: 'conduct', stacking: 'weapon', calcrim: ['3115'] },
  { id: 'pc-enh-12022_a_2', term: fixed(3), scope: 'conduct', stacking: 'weapon', calcrim: ['3116'] },
  { id: 'pc-enh-12022_b_1', term: fixed(1), scope: 'conduct', stacking: 'weapon', serious: 'PC 1192.7(c)(23)', calcrim: ['3145'],
    requiresNote: 'For carjacking or attempted carjacking the term is 1, 2 or 3 years (PC 12022(b)(2)), which has no Open P.C. row.' },
  { id: 'pc-enh-12022_c', term: triad(3, 4, 5), scope: 'conduct', stacking: 'weapon', calcrim: ['3131'], prison: 'PC 12022(c)(2)',
    requires: ['HS 11351', 'HS 11351.5', 'HS 11352', 'HS 11366.5', 'HS 11366.6', 'HS 11378', 'HS 11378.5', 'HS 11379', 'HS 11379.5', 'HS 11379.6'] },
  { id: 'pc-enh-12022_5_a', term: triad(3, 4, 10), ...GUN_USE, calcrim: ['3146'] },
  { id: 'pc-enh-12022_5_b', term: triad(5, 6, 10), ...GUN_USE, calcrim: ['3147'] },
  { id: 'pc-enh-12022_53_b', term: fixed(10), ...GUN_53, requires: LIST_53A, requiresNote: NOTE_53A, calcrim: ['3146'] },
  { id: 'pc-enh-12022_53_c', term: fixed(20), ...GUN_53, requires: LIST_53A, requiresNote: NOTE_53A, calcrim: ['3148'] },
  { id: 'pc-enh-12022_53_d', term: { kind: 'fixedIndeterminate', minYears: 25 }, ...GUN_53,
    requires: [...LIST_53A, 'PC 246', 'PC 26100(c)', 'PC 26100(d)'], requiresNote: NOTE_53A, calcrim: ['3149'] },
  { id: 'pc-enh-12022_53_e_1', ...GUN_53, requires: LIST_53A, requiresNote: NOTE_53A, calcrim: ['1402'],
    term: { kind: 'tiers', tiers: [{ label: '(b) use', months: 120 }, { label: '(c) discharge', months: 240 }, { label: '(d) discharge causing GBI or death', minYears: 25 }] },
    note: 'Vicarious finding: another principal used the gun. The count is treated as violent and serious because the statutes say "any violation of Section 12022.53".' },
  { id: 'pc-enh-12022_55', term: triad(5, 6, 10), ...GUN_USE, calcrim: ['3250'] },
  { id: 'pc-enh-12022_3_a', term: triad(3, 4, 10), scope: 'conduct', stacking: 'weapon', requires: LIST_120223, calcrim: ['3145', '3146'],
    serious: 'PC 1192.7(c)(8), (23)', ifProved: { label: 'The weapon was a firearm', violent: 'PC 667.5(c)(8)' },
    requiresNote: 'PC 220 only for a specified sexual offense.' },
  { id: 'pc-enh-12022_3_b', term: triad(1, 2, 5), scope: 'conduct', stacking: 'weapon', requires: LIST_120223, calcrim: ['3130', '3131'] },

  // Great bodily injury
  { id: 'pc-enh-12022_7_a', term: fixed(3), ...GBI, calcrim: ['3160'] },
  { id: 'pc-enh-12022_7_b', term: fixed(5), ...GBI, calcrim: ['3161'] },
  { id: 'pc-enh-12022_7_c', term: fixed(5), ...GBI, calcrim: ['3162'] },
  { id: 'pc-enh-12022_7_d', term: triad(4, 5, 6), ...GBI, calcrim: ['3162'] },
  { id: 'pc-enh-12022_7_e', term: triad(3, 4, 5), ...GBI, calcrim: ['3163'] },
  { id: 'pc-enh-12022_8', term: fixed(5), ...GBI, calcrim: ['3160'],
    requires: ['PC 220', 'PC 261(a)(2)', 'PC 261(a)(3)', 'PC 261(a)(6)', 'PC 262(a)(1)', 'PC 262(a)(2)', 'PC 262(a)(4)', 'PC 264.1', 'PC 288(b)', 'PC 289(a)', 'PC 286', 'PC 287', 'PC 288a'],
    requiresNote: 'PC 220 only for a specified sexual offense; PC 286, 287 and former 288a only when by force, violence, duress, menace or fear.' },
  { id: 'pc-enh-12022_9_a', term: fixed(5), ...GBI, calcrim: ['3250'] },
  { id: 'pc-enh-12022_95', term: fixed(4), scope: 'conduct', requires: ['PC 273a'], calcrim: ['3250'],
    ifProved: { label: 'Defendant personally inflicted great bodily injury', serious: 'PC 1192.7(c)(8)' } },
  { id: 'vc-enh-23558', term: { kind: 'perVictim', months: 12, max: 3 }, scope: 'conduct', requires: ['VC 23153', 'PC 191.5', 'PC 192.5(a)'], calcrim: ['3250'] },

  // Gang and hate crime
  { id: 'pc-enh-186_22_b_1_A', term: triad(2, 3, 4), scope: 'conduct', calcrim: ['1401'],
    serious: 'PC 1192.7(c)(28)', noBootstrap: true, ifProved: GANG_VIOLENT, needsReview: GANG_REVIEW },
  { id: 'pc-enh-186_22_b_1_B', term: fixed(5), scope: 'conduct', requiresClass: 'serious', calcrim: ['1401'] },
  { id: 'pc-enh-186_22_b_1_C', term: fixed(10), scope: 'conduct', requiresClass: 'violent', calcrim: ['1401'] },
  { id: 'pc-enh-186_22_b_4', scope: 'conduct', calcrim: ['1401'],
    term: { kind: 'alternativeScheme', tiers: [{ label: 'Home-invasion robbery, carjacking, PC 246, PC 12022.55', minYears: 15 }, { label: 'Extortion (PC 519), witness threats (PC 136.1)', minYears: 7 }] },
    requires: ['PC 211', 'PC 213(a)(1)(A)', 'PC 215', 'PC 246', 'PC 518', 'PC 136.1'],
    ifProved: GANG_VIOLENT, minimumGreaterOf: 'PC 186.22(b)(4)(A)' },
  { id: 'pc-enh-422_75_a', term: triad(1, 2, 3), scope: 'conduct', calcrim: ['1354'] },
  { id: 'pc-enh-422_75_b', term: triad(2, 3, 4), scope: 'conduct', calcrim: ['1354'] },

  // Victim
  { id: 'pc-enh-667_9_a', term: fixed(1), scope: 'conduct', requires: LIST_6679C, requiresNote: 'Burglary only in the first degree.', calcrim: ['3222'] },
  { id: 'pc-enh-667_9_b', term: fixed(2), scope: 'conduct', requires: LIST_6679C, requiresNote: 'Burglary only in the first degree.', calcrim: ['3222', '3100', '3101'] },
  { id: 'pc-enh-667_10_a', term: fixed(2), scope: 'conduct', requires: ['PC 289'], calcrim: ['3222', '3100', '3101'] },

  // Drug weight
  { id: 'hs-enh-11370_4_a', scope: 'conduct', prison: 'HS 11370.4(e)', requires: ['HS 11351', 'HS 11351.5', 'HS 11352'], calcrim: ['3200'],
    term: tiers([['Over 1 kg', 3], ['Over 4 kg', 5], ['Over 10 kg', 10], ['Over 20 kg', 15], ['Over 40 kg', 20], ['Over 80 kg', 25]]) },
  { id: 'hs-enh-11370_4_b', scope: 'conduct', prison: 'HS 11370.4(e)', requires: ['HS 11378', 'HS 11378.5', 'HS 11379', 'HS 11379.5'], calcrim: ['3200'],
    term: tiers([['Over 1 kg or 30 L', 3], ['Over 4 kg or 100 L', 5], ['Over 10 kg or 200 L', 10], ['Over 20 kg or 400 L', 15]]) },
  { id: 'hs-enh-11370_4_c', scope: 'conduct', prison: 'HS 11370.4(e)', requires: ['HS 11351', 'HS 11352'], calcrim: ['3200'],
    term: tiers([['Over 28.35 g (1 oz)', 3], ['Over 100 g', 5], ['Over 500 g', 7], ['Over 1 kg', 10], ['Over 4 kg', 13], ['Over 10 kg', 16], ['Over 20 kg', 19], ['Over 40 kg', 22], ['Over 80 kg', 25]]) },

  // Status (priors and custody status)
  { id: 'pc-enh-667_a_1', term: { kind: 'perPrior', months: 60 }, scope: 'status', requiresClass: 'serious', calcrim: ['3100', '3101'] },
  { id: 'pc-enh-667_5_a', term: { kind: 'perPrior', months: 36 }, scope: 'status', requiresClass: 'violent', calcrim: ['3102', '3100', '3101'] },
  { id: 'pc-enh-667_5_b', term: { kind: 'perPrior', months: 12 }, scope: 'status', calcrim: ['3102', '3100', '3101'] },
  { id: 'pc-enh-667_51_a', term: fixed(5), scope: 'status', requires: ['PC 288', 'PC 288.5'], calcrim: ['3100', '3101'],
    note: 'With two or more priors, PC 667.51(c) sets 15 to life instead, which has no Open P.C. row.' },
  { id: 'pc-enh-12022_1_b', term: fixed(2), scope: 'status', calcrim: ['3250'],
    note: 'If sentencing here comes before the primary offense, the statute stays this term (PC 12022.1(d)).' },

  // Alternative schemes
  { id: 'pc-enh-667_61', scope: 'conduct', requires: LIST_66761C, calcrim: ['3175', '3176', '3177', '3178', '3179', '3180', '3181', '3182', '3183'],
    term: { kind: 'alternativeScheme', tiers: [
      { label: '15 to life: one (e) circumstance (b)', minYears: 15 },
      { label: '25 to life: one (d) or two (e) circumstances (a), or a minor victim (j)(2), (m)', minYears: 25 },
      { label: 'Life without parole: minor victim (j)(1), (l)', lwop: true }] } },
  { id: 'pc-enh-667_e_1', scope: 'status', term: { kind: 'alternativeScheme', handledBy: 'strikes', tiers: [] }, calcrim: ['3100', '3101'] },
  { id: 'pc-enh-667_e_2', scope: 'status', term: { kind: 'alternativeScheme', handledBy: 'strikes', tiers: [] }, calcrim: ['3100', '3101'] },
];
export const enhancementById = new Map(ENHANCEMENTS.map(e => [e.id, e]));

/** True when the enhancement's list covers the offense, or it has no list. */
export function appliesTo(def: EnhancementDef, o: Pick<Offense, 'code' | 'section'>): boolean {
  if (!def.requires) return true;
  const s = `${o.code} ${o.section}`;
  return def.requires.some(r => s === r || s.startsWith(r + '('));
}
