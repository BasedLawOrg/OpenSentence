import { appliesTo, enhancementById, type EnhancementDef } from '../data/enhancements';
import { offenseById, type Offense } from '../data/openpc';
import { classify, defOf, isAttempt, isBlocked, type Classification } from './classify';
import { presentenceCredit, type PresentenceCredit } from './credits';
import { DateMath } from './dates';
import { deriveFlags, type Flag } from './flags';
import { cdcrProjection, computeRelease, termSteps, type CdcrProjection, type Release } from './release';
import { effectiveStrikes, superStrikeOnlyDismissed, thirdStrikeReason } from './strikes';
import { addTerms, compareTerms, fmtTerm, isMurder, isZero, resolvePunishment, scaleTerm, term, upperAllowed, UPPER_CITE, ZERO, type Resolved } from './terms';
import type { Count, EnhancementOnCount, Log, Prior, Scenario, Step, StepPart, Term, Warning } from './types';

export type Role = 'principal' | 'subordinate' | 'full_term' | 'concurrent' | 'stayed' | 'indeterminate' | 'misdemeanor' | 'unresolved' | 'not_convicted';
/** min is null for life without parole and death. */
export interface LifeTerm { countId: string; label: string; kind: 'life' | 'lwop' | 'death'; min: Term | null; cite: string; consecutive: boolean }
export interface CountResult {
  id: string; n: number; row: Offense; felony: boolean; role: Role; resolved: Resolved; classification: Classification;
  strikes: number; thirdStrike: boolean;
  /** Full terms, after strikes. */
  base: Term; enhancements: Term;
  /** What the count adds to the determinate total. */
  contributes: Term;
  /** The base part and enhancement part of `contributes`: full, or one-third for a subordinate count. */
  counted: { base: Term; enhancements: Term };
  /** Each enhancement's term as counted. One that was left out has no entry. */
  enhancementTerms: { id: string; term: Term; life?: Term }[];
}
export interface Result {
  counts: CountResult[];
  principalId: string | null;
  principalBase: Term; principalEnhancements: Term; subordinates: Term; fullTerm: Term;
  /** The two parts of `subordinates`. */
  subordinateBase: Term; subordinateEnhancements: Term;
  /** Determinate enhancements on life counts, including 667(a) on each third-strike count. */
  onLifeCounts: Term;
  statusEnhancements: Term;
  /** Everything consecutive, added up. Misdemeanors are separate. */
  aggregate: Term;
  /** The aggregate, or a concurrent count's term if that is longer. */
  determinate: Term;
  indeterminate: LifeTerm[];
  misdemeanorDays: number;
  confinement: { place: 'state_prison' | 'county_jail_1170h' | 'county_jail_misdemeanor' | 'none'; reasons: { text: string; cite: string }[] };
  prop57: { eligible: boolean; reason: string; cite: string } | null;
  credits: PresentenceCredit;
  release: Release | null;
  cdcr: CdcrProjection | null;
  banner1385: string | null;
  flags: Flag[];
  steps: Step[];
  warnings: Warning[];
}

const isScheme = (d: EnhancementDef) => d.term.kind === 'alternativeScheme';
const isGangTerm = (d: EnhancementDef) => d.id.startsWith('pc-enh-186_22_b_1');
const is53 = (d: EnhancementDef) => d.id.startsWith('pc-enh-12022_53');
const isFirearm = (d: EnhancementDef) => is53(d) || ['pc-enh-12022_a_1', 'pc-enh-12022_a_2', 'pc-enh-12022_c', 'pc-enh-12022_5_a', 'pc-enh-12022_5_b', 'pc-enh-12022_55'].includes(d.id);
/** The statutes PC 12022.53(f) names, whether or not the weapon was a firearm. */
const barredBy53 = (d: EnhancementDef) => !is53(d) && d.stacking === 'weapon';
const citeOf = (d: EnhancementDef) => { const o = offenseById.get(d.id)!; return `${o.code} ${o.section}`; };
/** What a PC 12022.53 finding may be stepped down to: a lesser 12022.53 subdivision (Tirado) or another firearm enhancement (McDavid). */
export function stepDowns(d: EnhancementDef): string[] {
  if (!is53(d)) return [];
  const own = ['b', 'c', 'd'].map(x => `pc-enh-12022_53_${x}`), i = own.indexOf(d.id);
  return [...(i > 0 ? own.slice(0, i).reverse() : []), 'pc-enh-12022_5_a', 'pc-enh-12022_5_b', 'pc-enh-12022_a_2', 'pc-enh-12022_a_1'];
}
const BANNER = 'The court must give great weight to proven mitigating circumstances (People v. Walker (2024) 16 Cal.5th 1024); this is not a rebuttable presumption. Prior strikes are governed by Romero / PC 1385(a), not 1385(c).';

export function calculate(s: Scenario, opts: { today?: Date } = {}): Result {
  const today = opts.today ?? DateMath.today();
  const log: Log = { steps: [], warnings: [] };
  const step = (label: string, value: string, cite: string, countId?: string, part?: StepPart) => log.steps.push({ label, value, cite, countId, part });
  const warn = (code: string, text: string, cite?: string, countId?: string, level: Warning['level'] = 'warn') => log.warnings.push({ code, level, text, cite, countId });

  const life: LifeTerm[] = [];
  const counts = s.counts.map((c): CountResult => countResult(c));

  function countResult(c: Count): CountResult {
    const at = (label: string, value: string, cite: string) => step(label, value, cite, c.id);
    const w = (code: string, text: string, cite?: string, level: Warning['level'] = 'warn') => warn(code, text, cite, c.id, level);
    if (c.status !== 'convicted') {
      const quiet: Log = { steps: [], warnings: [] };
      const { row, felony, resolved } = resolvePunishment(c, s, quiet);
      return { id: c.id, n: c.n, row, felony, role: 'not_convicted', resolved, classification: classify(c, row, felony), strikes: 0, thirdStrike: false, base: ZERO, enhancements: ZERO, contributes: ZERO, counted: { base: ZERO, enhancements: ZERO }, enhancementTerms: [] };
    }
    const { row, felony, resolved } = resolvePunishment(c, s, log);
    const k = classify(c, row, felony);
    const out: CountResult = { id: c.id, n: c.n, row, felony, role: 'unresolved', resolved, classification: k, strikes: 0, thirdStrike: false, base: ZERO, enhancements: ZERO, contributes: ZERO, counted: { base: ZERO, enhancements: ZERO }, enhancementTerms: [] };
    for (const f of ['serious', 'violent'] as const) if (k[f].length) at(`Counts as ${f}`, k[f][0].text, [...new Set(k[f].map(r => r.cite))].join('; '));

    if (!felony) {
      if (c.enhancements.length) w('misdemeanor-enhancements', 'Felony enhancements do not apply to a misdemeanor, so they were left out.', 'PC 17(b)', 'block');
      if (resolved.kind === 'misdemeanor') out.role = c.mode === 'STAYED_654' ? 'stayed' : 'misdemeanor';
      return out;
    }

    let mode = c.mode;
    out.strikes = effectiveStrikes(s, c).length;
    if (c.mandatoryConsecutive && out.strikes) {
      if (mode === 'CC') { mode = 'CS'; at('Consecutive term required', 'Concurrent changed to consecutive', 'PC 667(c)(6)-(7)'); }
      if (mode === 'STAYED_654') w('654-mandatory-cs', 'This count is stayed under PC 654 but also marked as a different occasion with different facts. Those conflict.', 'PC 654; PC 667(c)(6)-(7)');
    }
    const consecutive = mode === 'CS' || mode === 'FULL_TERM_CS', stayed = mode === 'STAYED_654';
    if (mode === 'FULL_TERM_CS' && !c.fullTermReason) w('full-term-reason', 'Pick the statute that allows a full consecutive term.', 'PC 1170.1(h)');

    validate(c, row, k);
    for (const f of ['serious', 'violent'] as const) if (k[f].length && k[f].every(r => r.stayed))
      w('stayed-finding', `This count is ${f} only because of a stayed enhancement finding. Whether a stayed finding counts is unsettled.`, k[f][0].cite);
    // PC 186.22(b)(5) replaces the added gang term when the felony itself carries life (Lopez, Montes).
    const ownLife = resolved.kind === 'life' || resolved.kind === 'lwop' || resolved.kind === 'death';
    const gangOnLife = ownLife && c.enhancements.some(e => e.status === 'imposed' && isGangTerm(defOf(e)));
    const { term: enh, lives, each } = conductEnhancements(c, row, stayed, gangOnLife);
    out.enhancements = enh; out.enhancementTerms = each;

    const scheme = c.enhancements.find(e => e.status === 'imposed' && isScheme(defOf(e)) && (defOf(e).term as { handledBy?: string }).handledBy !== 'strikes');
    if (resolved.kind === 'unresolved' && !scheme) return out;

    // The base punishment before strikes; an alternative scheme replaces it (5.6).
    let base: { kind: 'determinate' | 'life'; term: Term } | { kind: 'lwop' | 'death' };
    let cite = resolved.kind === 'unresolved' ? '' : resolved.cite, label = 'Life term', enhInMinimum = false;
    if (resolved.kind === 'life') base = { kind: 'life', term: resolved.min };
    else if (resolved.kind === 'determinate') base = { kind: 'determinate', term: resolved.chosen };
    else base = { kind: resolved.kind === 'death' ? 'death' : 'lwop' };
    if (scheme) {
      const d = defOf(scheme);
      const tiers = (d.term as { tiers: { label: string; minYears?: number; lwop?: boolean }[] }).tiers;
      const tier = tiers[scheme.tier ?? -1];
      if (!tier) {
        w('pick-tier', `Pick a term for ${citeOf(d)}. It is ignored until you do.`, citeOf(d));
        if (resolved.kind === 'unresolved') return out;
      } else {
        cite = citeOf(d); label = tier.label;
        if (tier.lwop) base = { kind: 'lwop' };
        else {
          base = { kind: 'life', term: term(tier.minYears! * 12) };
          at('Alternative life term replaces the base term', `${tier.minYears} years to life`, cite);
        }
        if (d.minimumGreaterOf && resolved.kind === 'determinate') {
          enhInMinimum = true;
          if (!isZero(enh)) w('gang-life-enhancements', 'Enhancements are counted only inside the determinate alternative for this minimum, not added on top of the life term. No case was found on point.', d.minimumGreaterOf);
        }
      }
    }

    const third = thirdStrikeReason(s, c, k);
    if (gangOnLife) {
      at('Gang finding on a life felony', 'The added gang term does not apply', 'PC 186.22(b)(5); People v. Lopez (2005) 34 Cal.4th 1002');
      if (!scheme && base.kind === 'life' && compareTerms(base.term, term(180)) < 0) {
        base = { kind: 'life', term: term(180) };
        cite = `${cite}; PC 186.22(b)(5)`;
        at('Gang minimum before parole', '15 years', 'PC 186.22(b)(5); People v. Montes (2003) 31 Cal.4th 350');
        if (out.strikes && !third) at('The gang minimum is subject to the strike', 'Doubled for a second strike', 'People v. Jefferson (1999) 21 Cal.4th 86, 101-102');
      }
    }
    if (third && gangOnLife && out.strikes > 1) w('gang-life-third-strike', 'Whether a third strike triples the 15-year gang minimum is unsettled. It is included in the calculation here.', 'PC 186.22(b)(5); PC 1170.12(c)(2)(A)');
    if (third && superStrikeOnlyDismissed(s, c, k)) w('super-strike-romero', 'The only super-strike was dismissed for this count under Romero. It still brings third-strike sentencing here, but no case was found on point.', 'PC 1170.12(c)(2)(C)(iv)');
    const factor = !third && out.strikes ? 2 : 1;
    if (base.kind === 'determinate' || base.kind === 'life') {
      const before = base.term;
      if (factor === 2) {
        base = { ...base, term: scaleTerm(before, 2) };
        at(base.kind === 'life' ? 'Second strike: minimum doubled' : 'Second strike: base term doubled', fmtTerm(base.term), 'PC 667(e)(1); PC 1170.12(c)(1)');
        if (out.strikes > 1) at('Second-strike sentencing with two or more strikes', 'Current offense is not serious or violent, and no exception applies', 'PC 1170.12(c)(2)(C)');
      }
      if (enhInMinimum && resolved.kind === 'determinate') {
        const det = addTerms(scaleTerm(resolved.chosen, factor), enh), larger = compareTerms(det, base.term) > 0 ? det : base.term;
        at('Gang life minimum', `Greater of ${fmtTerm(base.term)} and the determinate term, ${fmtTerm(det)}`, 'PC 186.22(b)(4)(A)');
        if (factor === 2) w('gang-life-strike', 'No case was found on how a strike doubles this minimum. The listed term and the base term are doubled; enhancements are not.', 'PC 186.22(b)(4); PC 667(e)(1)');
        base = { kind: 'life', term: larger };
      }
      if (third) {
        const own = k.serious.length ? groups667a().length * 60 : 0;
        const options: [string, Term][] = [
          ['three times the term otherwise provided', scaleTerm(base.term, 3)], ['25 years', term(300)],
          ['the PC 1170 term with enhancements', addTerms(before, enhInMinimum ? ZERO : enh, term(own))]];
        const best = options.reduce((a, b) => (compareTerms(b[1], a[1]) > 0 ? b : a));
        at('Third strike', third.text, third.cite);
        at('Third-strike minimum', `${fmtTerm(best[1])}: ${best[0]} is the greatest of ${options.map(o => fmtTerm(o[1])).join(', ')}`, 'PC 667(e)(2)(A); PC 1170.12(c)(2)(A)(i)-(iii)');
        if (best === options[2]) at('Enhancements also added separately', 'The minimum already includes them', 'People v. Dotson (1997) 16 Cal.4th 547, 559-560');
        base = { kind: 'life', term: best[1] };
        cite = 'PC 1170.12(c)(2)(A)'; label = 'Third strike';
        out.thirdStrike = true;
      }
    }

    if (base.kind === 'determinate') {
      out.base = base.term;
      out.role = stayed ? 'stayed' : mode === 'CC' ? 'concurrent' : mode === 'FULL_TERM_CS' ? 'full_term' : 'subordinate';
    } else {
      out.role = stayed ? 'stayed' : 'indeterminate';
      if (base.kind === 'life') out.base = base.term;
      if (!stayed) {
        life.push({ countId: c.id, label, kind: base.kind, min: base.kind === 'life' ? base.term : null, cite, consecutive });
        if (enhInMinimum) { out.enhancements = ZERO; out.enhancementTerms = out.enhancementTerms.filter(x => x.life); }
      }
    }
    if (!stayed) for (const l of lives) life.push({ ...l, consecutive });
    if (stayed) at('Stayed', 'Adds nothing to the total', 'PC 654');
    if (out.role === 'concurrent') at('Concurrent', `${fmtTerm(addTerms(out.base, out.enhancements))}, served at the same time`, 'PC 669');
    return out;
  }

  /** PC 667(a)(1): one per separately tried case. Adult priors only, not dismissed under SB 1393. */
  function groups667a(): string[] {
    return [...new Set(s.priors.filter(p => p.allege667a && !p.juvenile && !p.sb1393Dismissed && p.isSeriousOrViolent).map(p => p.proceedingGroup))];
  }

  /** The term an imposed enhancement carries, before any one-third reduction. */
  function conductEnhancements(c: Count, row: Offense, stayed: boolean, skipGang: boolean): { term: Term; lives: LifeTerm[]; each: CountResult['enhancementTerms'] } {
    let total = ZERO;
    const each: CountResult['enhancementTerms'] = [];
    const lives: LifeTerm[] = [];
    for (const e of c.enhancements) {
      const orig = defOf(e);
      if (e.status !== 'imposed' || orig.scope === 'status' || isScheme(orig) || isBlocked(orig, row, c) || (skipGang && isGangTerm(orig))) continue;
      const v = enhancementTerm(e, c);
      if (v.life) lives.push({ countId: c.id, label: `Enhancement ${v.cite}`, kind: 'life', min: v.life, cite: v.cite, consecutive: !stayed });
      if (v.life || !isZero(v.term)) each.push({ id: e.id, term: v.term, life: v.life });
      total = addTerms(total, v.term);
    }
    return { term: total, lives, each };
  }

  function enhancementTerm(e: EnhancementOnCount, c: Count): { term: Term; life?: Term; cite: string } {
    const w = (code: string, text: string, cite?: string) => warn(code, text, cite, c.id);
    const orig = defOf(e), lesser = e.stepDownTo ? enhancementById.get(e.stepDownTo) : undefined;
    const d = lesser ?? orig;
    let cite = citeOf(d);
    if (lesser) {
      if (is53(orig) && isFirearm(lesser)) cite += is53(lesser) ? '; People v. Tirado (2022) 12 Cal.5th 688' : '; People v. McDavid (2024) 15 Cal.5th 1015';
      else w('step-down', `Stepping ${citeOf(orig)} down to ${citeOf(lesser)} is an attorney-supplied what-if. Tirado and McDavid cover only 12022.53 firearm enhancements.`);
    }
    const done = (t: Term, note = '') => { step(`Enhancement ${citeOf(d)}${note}`, fmtTerm(t), cite, c.id, 'enhancement'); return { term: t, cite }; };
    const t = d.term;
    switch (t.kind) {
      case 'fixed': return done(term(t.months));
      case 'triad': {
        let choice = e.choice ?? 'mid';
        if (choice === 'up' && !upperAllowed(e.aggravatorBasis, s)) {
          w('enhancement-upper-locked', `The upper term of ${citeOf(d)} is locked until its facts are proved. The middle term is used.`, `PC 1170.1(d)(2); ${UPPER_CITE}`);
          choice = 'mid';
        }
        return done(term({ low: t.low, mid: t.mid, up: t.up }[choice]), `, ${{ low: 'low', mid: 'middle', up: 'upper' }[choice]} term`);
      }
      case 'tiers': {
        const tier = t.tiers[e.tier ?? -1];
        if (!tier) { w('pick-tier', `Pick a term for ${citeOf(d)}. It adds nothing until you do.`, cite); return { term: ZERO, cite }; }
        if (tier.minYears) { step(`Enhancement ${citeOf(d)}`, `${tier.minYears} years to life`, cite, c.id, 'enhancement'); return { term: ZERO, life: term(tier.minYears * 12), cite }; }
        return done(term(tier.months!), `, ${tier.label}`);
      }
      case 'fixedIndeterminate':
        step(`Enhancement ${citeOf(d)}`, `${t.minYears} years to life`, cite, c.id, 'enhancement');
        return { term: ZERO, life: term(t.minYears * 12), cite };
      case 'perVictim': {
        const n = Math.max(0, Math.min(e.victims ?? 1, t.max));
        if ((e.victims ?? 1) > t.max) w('victim-cap', `At most ${t.max} victims count.`, cite);
        return done(term(t.months * n), `, ${n} victim${n === 1 ? '' : 's'}`);
      }
      default: return { term: ZERO, cite };
    }
  }

  /** Step 5.7. Everything here warns; only PC 12022.7(g) keeps a term out of the math. */
  function validate(c: Count, row: Offense, k: Classification) {
    const w = (code: string, text: string, cite?: string, level: Warning['level'] = 'warn') => warn(code, text, cite, c.id, level);
    for (const e of c.enhancements) {
      const d = defOf(e);
      if (e.status === 'dismissed') continue;
      if (d.needsReview) w('needs-review', `${citeOf(d)}: ${d.needsReview}`, citeOf(d));
      if (d.note) w('enhancement-note', d.note, citeOf(d), 'info');
      if (d.requiresNote) w('enhancement-note', d.requiresNote, citeOf(d), 'info');
      if (d.ifProved && !e.factProved && appliesTo({ ...d, requires: d.ifProved.requires }, row))
        w('fact-not-proved', `If this was proved, tick it: "${d.ifProved.label}". It changes whether the count is ${d.ifProved.violent ? 'violent' : 'serious'}.`, d.ifProved.violent ?? d.ifProved.serious);
      if (isBlocked(d, row, c)) w('12022.7g', `${citeOf(d)} cannot be added to a completed murder, manslaughter or arson. It was left out.`, 'PC 12022.7(g)', 'block');
      else if (/12022_7_[abcd]$/.test(d.id) && /(GBI|SERIOUS BODILY)/.test(row.desc) && !/(POSSIBLE|LIKELY)/.test(row.desc))
        w('gbi-element', `Great bodily injury looks like an element of ${row.code} ${row.section}. If it is, ${citeOf(d)} does not apply.`, 'PC 12022.7(g)');
      if (!appliesTo(d, row)) w('wrong-base-offense', `${citeOf(d)} does not list ${row.code} ${row.section}.`, citeOf(d));
      if (d.requiresClass) {
        // A gang finding can't bootstrap the greater gang terms.
        const why = k[d.requiresClass].filter(r => !(r.gangFinding && d.id.startsWith('pc-enh-186_22')));
        if (!why.length) w('wrong-class', `${citeOf(d)} needs a ${d.requiresClass} felony, and this count is not one on its own.`, citeOf(d));
      }
      if (d.term.kind === 'perPrior') w('prior-on-count', `${citeOf(d)} comes from the priors list, not from a count. It adds nothing here.`, citeOf(d), 'block');
    }
    const imposed = c.enhancements.filter(e => e.status === 'imposed' && !isBlocked(defOf(e), row, c))
      .map(e => ({ e, d: (e.stepDownTo && enhancementById.get(e.stepDownTo)) || defOf(e) })).filter(x => !isScheme(x.d));
    const live = imposed.map(x => x.d);
    const gbi = live.filter(d => d.stacking === 'gbi'), weapon = live.filter(d => d.stacking === 'weapon'), g53 = live.filter(is53);
    const both = 'The total still includes both.';
    const lifeGun = imposed.some(({ e, d }) => d.id === 'pc-enh-12022_53_d' || (d.id === 'pc-enh-12022_53_e_1' && e.tier === 2));
    if (live.some(isGangTerm) && c.enhancements.some(e => e.status === 'imposed' && e.catalogId === 'pc-enh-186_22_b_4')) w('stack-gang', `The added gang term does not go with the gang life term. ${both}`, 'PC 186.22(b)(1); People v. Lopez (2005) 34 Cal.4th 1002, fn. 2');
    if (gbi.length > 1) w('stack-gbi', `Only one great bodily injury enhancement may be imposed per offense, the greatest. ${both}`, 'PC 1170.1(g)');
    if (g53.length > 1) w('stack-12022.53', `Only one PC 12022.53 term may be imposed per crime, the longest. ${both}`, 'PC 12022.53(f)');
    if (g53.length && live.some(barredBy53)) w('stack-firearm', `Another firearm enhancement can't be added to PC 12022.53; it should be imposed and stayed. ${both}`, 'PC 12022.53(f)');
    if (!g53.length && weapon.length > 1) w('stack-weapon', `Only one weapon enhancement may be imposed per offense, the greatest. ${both}`, 'PC 1170.1(f)');
    if (lifeGun && gbi.length) w('stack-12022.53d-gbi', `A great bodily injury enhancement can't be added to PC 12022.53(d). ${both}`, 'PC 12022.53(f)');
    if (live.some(d => d.id === 'pc-enh-12022_53_e_1') && live.some(d => d.id.startsWith('pc-enh-186_22')))
      w('stack-gang-vicarious', `A gang enhancement can't be added to PC 12022.53(e)(1) unless the defendant personally used or discharged a firearm. ${both}`, 'PC 12022.53(e)(2)');
  }

  // ---- 5.5 Determinate aggregation.
  const src = new Map(s.counts.map(c => [c.id, c]));
  const full = (r: CountResult) => addTerms(r.base, r.enhancements);
  const candidates = counts.filter(r => r.role === 'subordinate');
  const third = (r: CountResult) => ({
    base: r.resolved.kind === 'determinate' ? scaleTerm(r.resolved.middle, r.strikes ? 2 : 1, 3) : ZERO, enh: scaleTerm(r.enhancements, 1, 3) });
  const asSubordinate = (r: CountResult) => addTerms(third(r).base, third(r).enh);
  // On a tie, the principal is the count that would add the most as a subordinate, which gives the lower total.
  const longest = candidates.reduce<CountResult | null>((a, b) => {
    const d = a ? compareTerms(full(b), full(a)) : 1;
    return d > 0 || (d === 0 && compareTerms(asSubordinate(b), asSubordinate(a!)) > 0) ? b : a;
  }, null);
  const chosen = candidates.filter(r => src.get(r.id)!.principalOverride);
  const principal = chosen[0] ?? longest;
  if (chosen.length) warn('principal-override', `Count ${principal!.n} was made the principal term by hand.${principal !== longest ? ` Count ${longest!.n} is longer and is normally the principal.` : ''}`, 'PC 1170.1(a)', principal!.id);

  let subordinateBase = ZERO, subordinateEnhancements = ZERO, subordinates = ZERO, fullTerm = ZERO, onLifeCounts = ZERO;
  if (principal) {
    principal.role = 'principal';
    principal.contributes = full(principal);
    principal.counted = { base: principal.base, enhancements: principal.enhancements };
    step(`Count ${principal.n} is the principal term`, fmtTerm(principal.contributes), 'PC 1170.1(a)', principal.id, 'principal');
  }
  for (const r of counts) {
    if (r.role === 'subordinate' && r.resolved.kind === 'determinate') {
      const { base, enh } = third(r);
      r.contributes = addTerms(base, enh);
      r.counted = { base, enhancements: enh };
      r.enhancementTerms = r.enhancementTerms.map(x => ({ ...x, term: scaleTerm(x.term, 1, 3) }));
      subordinateBase = addTerms(subordinateBase, base);
      subordinateEnhancements = addTerms(subordinateEnhancements, enh);
      subordinates = addTerms(subordinates, r.contributes);
      step(`Count ${r.n}: one-third of the middle term${r.strikes ? ', doubled' : ''}`, fmtTerm(base), r.strikes ? 'PC 1170.1(a); PC 667(e)(1)' : 'PC 1170.1(a)', r.id, 'subordinate');
      if (!isZero(enh)) step(`Count ${r.n}: one-third of the enhancements`, fmtTerm(enh), 'PC 1170.1(a)', r.id, 'subordinate');
    } else if (r.role === 'full_term') {
      r.contributes = full(r);
      r.counted = { base: r.base, enhancements: r.enhancements };
      fullTerm = addTerms(fullTerm, r.contributes);
      step(`Count ${r.n}: full consecutive term`, fmtTerm(r.contributes), `PC ${src.get(r.id)!.fullTermReason ?? '1170.1(h)'}`, r.id, 'full_term');
    }
  }

  // ---- Status enhancements.
  const live = counts.filter(r => r.felony && !['stayed', 'not_convicted', 'unresolved'].includes(r.role));
  const groups = groups667a();
  let status = ZERO;
  for (const p of s.priors) {
    if (p.allege667a && p.juvenile) warn('667a-juvenile', `${p.section}: a juvenile adjudication never supports PC 667(a), so it was left out.`, 'PC 667(a)(1)', undefined, 'block');
    if (p.allege667a && !p.juvenile && !p.isSeriousOrViolent) warn('667a-not-serious', `${p.section}: PC 667(a) needs a serious prior, so it was left out.`, 'PC 667(a)(1), (4)', undefined, 'block');
    if (p.isStrike && !p.isSeriousOrViolent) warn('strike-not-serious', `${p.section} is marked as a strike but not as serious or violent. It does not affect PC 1170(h) or 667(a) until it is.`, 'PC 667(d)(1)');
  }
  const strikeGroups = s.priors.filter(p => p.isStrike).map(p => p.proceedingGroup);
  if (new Set(strikeGroups).size < strikeGroups.length && live.some(r => r.strikes > 1)) warn('strikes-same-case', 'Two strikes come from the same case. If both rest on a single act against a single victim, they count as one strike.', 'People v. Vargas (2014) 59 Cal.4th 635');
  if (groups.length) {
    const seriousOther = live.some(r => !r.thirdStrike && r.classification.serious.length);
    if (seriousOther) {
      const t = term(60 * groups.length);
      status = addTerms(status, t);
      step(`Prior serious felony, ${groups.length} × 5 years, once for the determinate term`, fmtTerm(t), 'PC 667(a)(1); People v. Sasser (2015) 61 Cal.4th 1', undefined, 'status');
    } else if (!live.some(r => r.classification.serious.length)) warn('667a-no-serious', 'PC 667(a) is alleged, but no current count is a serious felony, so nothing was added.', 'PC 667(a)(1)', undefined, 'info');
  }
  for (const r of counts) {
    if (r.role !== 'indeterminate') continue;
    let t = r.enhancements;
    if (r.thirdStrike && groups.length && r.classification.serious.length) {
      const five = term(60 * groups.length);
      t = addTerms(t, five);
      step(`Count ${r.n}: prior serious felony on this third-strike count, ${groups.length} × 5 years`, fmtTerm(five), 'PC 667(a)(1); People v. Williams (2004) 34 Cal.4th 397', r.id, 'on_life');
    }
    r.enhancements = t;
    if (isZero(t)) continue;
    if (src.get(r.id)!.mode === 'CC' && !(src.get(r.id)!.mandatoryConsecutive && r.strikes)) {
      warn('life-concurrent', `Count ${r.n} is a concurrent life term. Its ${fmtTerm(t)} of enhancements is not in the determinate total.`, 'PC 669', r.id);
      continue;
    }
    r.contributes = t;
    onLifeCounts = addTerms(onLifeCounts, t);
    step(`Count ${r.n}: determinate enhancements on a life term, in full`, fmtTerm(t), 'People v. Felix (2000) 22 Cal.4th 651, 656', r.id, 'on_life');
  }
  // Jones: when PC 667(a) is imposed on a prior, that prior carries no PC 667.5 term.
  const imposed667a = live.some(r => r.classification.serious.length);
  const covered = (p: Prior) => imposed667a && p.allege667a && !p.juvenile && !p.sb1393Dismissed && p.isSeriousOrViolent;
  for (const p of s.priors) if (covered(p) && (p.allege6675a || p.allege6675b))
    step(`${p.section}: no PC 667.5 term, because PC 667(a) is imposed on the same prior`, '0', 'PC 667(a)(2); People v. Jones (1993) 5 Cal.4th 1142, 1150', undefined, 'status');
  const terms6675 = s.priors.filter(p => p.allege6675a && !covered(p)).length, sexual6675 = s.priors.filter(p => p.allege6675b && !covered(p)).length;
  if (terms6675) {
    if (live.some(r => r.classification.violent.length)) { const t = term(36 * terms6675); status = addTerms(status, t); step(`Prior violent-felony prison terms, ${terms6675} × 3 years`, fmtTerm(t), 'PC 667.5(a)', undefined, 'status'); }
    else warn('6675a-no-violent', 'PC 667.5(a) is alleged, but no current count is a violent felony, so nothing was added.', 'PC 667.5(a)', undefined, 'info');
  }
  if (sexual6675 && live.length) { const t = term(12 * sexual6675); status = addTerms(status, t); step(`Prior terms for a sexually violent offense, ${sexual6675} × 1 year`, fmtTerm(t), 'PC 667.5(b)', undefined, 'status'); }
  // Other status enhancements sit on a count but are added once, in full.
  const seen = new Set<string>();
  for (const r of live) for (const e of src.get(r.id)!.enhancements) {
    const d = defOf(e);
    if (e.status !== 'imposed' || d.scope !== 'status' || isScheme(d) || d.term.kind === 'perPrior' || seen.has(d.id)) continue;
    seen.add(d.id);
    const v = enhancementTerm(e, src.get(r.id)!);
    status = addTerms(status, v.term);
    r.enhancementTerms = [...r.enhancementTerms, { id: e.id, term: v.term, life: v.life }];
    step(`Status enhancement ${citeOf(d)}, added once`, fmtTerm(v.term), v.cite, undefined, 'status');
  }

  const aggregate = addTerms(principal?.contributes ?? ZERO, subordinates, fullTerm, onLifeCounts, status);
  if (principal && !chosen.length) {
    const other = candidates.filter(r => r !== principal && compareTerms(full(r), full(principal)) === 0)
      .reduce<CountResult | null>((a, b) => (!a || compareTerms(asSubordinate(b), asSubordinate(a)) < 0 ? b : a), null);
    const gap = other ? compareTerms(asSubordinate(principal), asSubordinate(other)) : 0;
    if (other && gap > 0) warn('principal-tie', `Counts ${principal.n} and ${other.n} tie for the longest term. With count ${other.n} as principal, the consecutive total would be ${fmtTerm(addTerms(aggregate, { months: 0, days: gap }))} instead of ${fmtTerm(aggregate)}.`, 'PC 1170.1(a)', principal.id, 'info');
  }
  // A concurrent term runs alongside; it controls only when it is the longer one.
  let determinate = aggregate;
  const cc = counts.filter(r => r.role === 'concurrent').reduce<CountResult | null>((a, b) => (!a || compareTerms(full(b), full(a)) > 0 ? b : a), null);
  if (cc && compareTerms(addTerms(full(cc), status), aggregate) > 0) {
    determinate = addTerms(full(cc), status);
    if (principal || !isZero(fullTerm)) warn('concurrent-longer', `Count ${cc.n} is concurrent but longer than the consecutive terms, so it controls.`, 'PC 669', cc.id);
  }
  if (counts.some(r => r.felony && r.role !== 'not_convicted')) step('Determinate total', fmtTerm(determinate), 'PC 1170.1(a); PC 669', undefined, 'total');
  if (life.length && !isZero(determinate)) step('Order of service', 'The determinate term is served first', 'PC 669', undefined, 'total');

  // ---- 654 groups (AB 518).
  const by654 = new Map<string, CountResult[]>();
  for (const r of counts) { const g = src.get(r.id)!.group654; if (g && r.role !== 'not_convicted') by654.set(g, [...(by654.get(g) ?? []), r]); }
  for (const [g, rs] of by654) {
    const executed = rs.filter(r => r.role !== 'stayed').length;
    if (executed !== 1) warn('654-group', executed ? `PC 654 group ${g} has ${executed} counts that aren't stayed. Pick one to execute.` : `Every count in PC 654 group ${g} is stayed. Pick one to execute.`, 'PC 654(a)');
  }

  // ---- Misdemeanors.
  const misd = counts.filter(r => r.role === 'misdemeanor');
  let misdemeanorDays = 0;
  for (const r of misd) {
    const days = r.resolved.kind === 'misdemeanor' ? r.resolved.days : 0;
    if (src.get(r.id)!.mode === 'CC') warn('misdemeanor-cc', `Count ${r.n}'s ${days} days run at the same time and add nothing to the total.`, 'PC 669', r.id, 'info');
    else misdemeanorDays += days;
  }
  if (misd.length) step('Misdemeanor days', `${misdemeanorDays} days`, 'PC 669', undefined, 'misdemeanor');

  // ---- Classification of the whole case. Stayed counts still count.
  const convicted = counts.filter(r => r.role !== 'not_convicted'), felonies = convicted.filter(r => r.felony);
  const violent = felonies.filter(r => r.classification.violent.length);
  const murder = felonies.some(r => isMurder(r.row) && !isAttempt(src.get(r.id)!));

  const confinement = confine();
  for (const r of confinement.reasons) step('Place of confinement', r.text, r.cite, undefined, 'confinement');
  function confine(): Result['confinement'] {
    if (!convicted.length) return { place: 'none', reasons: [] };
    if (!felonies.length) return { place: 'county_jail_misdemeanor', reasons: [{ text: 'Misdemeanors only', cite: 'PC 19.2' }] };
    const why: { text: string; cite: string }[] = [];
    if (life.length) why.push({ text: 'A life term is imposed', cite: 'PC 1168(b)' });
    for (const r of felonies) {
      if (!r.row.pc1170h) why.push({ text: `Count ${r.n} is not a PC 1170(h) felony`, cite: `${r.row.code} ${r.row.section}` });
      if (r.classification.serious.length || r.classification.violent.length) why.push({ text: `Count ${r.n} is a serious or violent felony`, cite: 'PC 1170(h)(3)' });
      if (r.classification.sexReg) why.push({ text: `Count ${r.n} requires sex-offender registration`, cite: 'PC 1170(h)(3)' });
      for (const e of src.get(r.id)!.enhancements) if (defOf(e).prison && (e.status === 'imposed' || e.status === 'punishment_struck')) why.push({ text: `Count ${r.n} has a ${citeOf(defOf(e))} finding`, cite: defOf(e).prison! });
    }
    for (const p of s.priors.filter(x => x.isSeriousOrViolent)) {
      if (p.notEstablishedFor1170h) warn('1170h-override', `${p.section}: marked as not established for PC 1170(h), so it does not bar county jail.`, 'PC 1170(h)(3)');
      else why.push({ text: `Prior serious or violent felony: ${p.section}${p.romeroCountIds.length ? '. A Romero dismissal does not restore county jail' : ''}`,
        cite: p.romeroCountIds.length ? 'PC 1170(h)(3); People v. Griffis (2013) 212 Cal.App.4th 956; In re Varnell (2003) 30 Cal.4th 1132' : 'PC 1170(h)(3)' });
    }
    if (s.priorPc290) why.push({ text: 'Prior sex-offender registration requirement', cite: 'PC 1170(h)(3)' });
    if (s.finding186_11) why.push({ text: 'Aggravated white-collar crime finding', cite: 'PC 1170(h)(3); PC 186.11' });
    return why.length ? { place: 'state_prison', reasons: why } : { place: 'county_jail_1170h', reasons: [{ text: 'Nothing bars county jail', cite: 'PC 1170(h)(2)' }] };
  }

  const prop57 = !felonies.length ? null : violent.length
    ? { eligible: false, reason: `Count ${violent[0].n} is a violent felony${violent[0].role === 'stayed' ? ', even though it is stayed' : ''}`, cite: 'In re Mohammad (2022) 12 Cal.5th 518' }
    : { eligible: true, reason: 'Eligible (nonviolent offender)', cite: 'Cal. Const., art. I, § 32(a)(1)' };

  // ---- 1385(c) banner: enhancements only, never strikes or alternative schemes.
  const alleged = s.counts.filter(c => c.status !== 'dismissed').reduce((n, c) => n + c.enhancements.filter(e => !isScheme(defOf(e))).length, 0)
    + s.priors.reduce((n, p) => n + +p.allege6675a + +p.allege6675b, 0) + new Set(s.priors.filter(p => p.allege667a && !p.juvenile).map(p => p.proceedingGroup)).size;
  const lifeMonths = life.filter(l => l.consecutive && l.min).reduce((n, l) => n + l.min!.months, 0);
  const banner1385 = alleged > 1 || (alleged === 1 && determinate.months + lifeMonths > 240) ? BANNER : null;

  // ---- Credits and release.
  const credits = presentenceCredit(s, { murder, violent: violent.length > 0 }, today, log);
  const start = DateMath.parse(s.sentencingDate) ?? today;
  let release: Release | null = null, cdcr: CdcrProjection | null = null;
  if (confinement.place === 'county_jail_1170h' || confinement.place === 'county_jail_misdemeanor') {
    let custody = determinate;
    if (s.mandatorySupervision && confinement.place === 'county_jail_1170h') {
      const ms = compareTerms(s.mandatorySupervision, determinate) > 0 ? determinate : s.mandatorySupervision;
      custody = fromDiff(determinate, ms);
      step('Split sentence', `${fmtTerm(custody)} in custody, ${fmtTerm(ms)} on mandatory supervision`, 'PC 1170(h)(5)', undefined, 'release');
    }
    if (!isZero(custody) || misdemeanorDays) {
      release = computeRelease(custody, misdemeanorDays, credits.total, credits.tier, start);
      termSteps(log, start, release.termDays, credits.total, release.rest);
      step(`Release estimate: ${release.serve} days to serve, ${release.conduct} days of conduct credit`, DateMath.iso(release.date), `${credits.cite}; estimate only`, undefined, 'release');
    }
  } else if (confinement.place === 'state_prison' && !life.length && !isZero(determinate)) {
    cdcr = cdcrProjection(determinate, credits.total, violent.length > 0, s.release.cdcrGroup, start, log);
  } else if (life.length) warn('life-no-release', 'Parole eligibility depends on the minimum term; not estimated.', undefined, undefined, 'info');

  const partial = {
    counts, principalId: principal?.id ?? null,
    principalBase: principal?.base ?? ZERO, principalEnhancements: principal?.enhancements ?? ZERO,
    subordinates, subordinateBase, subordinateEnhancements, fullTerm, onLifeCounts, statusEnhancements: status, aggregate, determinate, indeterminate: life, misdemeanorDays,
    confinement, prop57, credits, release, cdcr, banner1385,
  };
  return { ...partial, flags: deriveFlags(s, partial), steps: log.steps, warnings: log.warnings };
}

const fromDiff = (a: Term, b: Term): Term => { const d = a.months * 30 + a.days - b.months * 30 - b.days; return { months: Math.floor(d / 30), days: d % 30 }; };
