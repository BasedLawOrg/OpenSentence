import { enhancementById } from '../data/enhancements';
import { offenseById } from '../data/openpc';
import type { Case } from '../engine/types';

/** Checks the shape of an imported file, so a damaged one can't break the app later. */
type Check = (v: unknown, at: string) => void;
class BadShape extends Error {}
const fail = (at: string, want: string): never => { throw new BadShape(`${at} should be ${want}`); };
const str: Check = (v, at) => { if (typeof v !== 'string') fail(at, 'text'); };
const id: Check = (v, at) => { if (typeof v !== 'string' || !v) fail(at, 'a non-empty id'); };
const bool: Check = (v, at) => { if (typeof v !== 'boolean') fail(at, 'true or false'); };
const num: Check = (v, at) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) fail(at, 'a number, zero or more'); };
const oneOf = (...xs: string[]): Check => (v, at) => { if (!xs.includes(v as string)) fail(at, `one of ${xs.join(', ')}`); };
const opt = (c: Check): Check => (v, at) => { if (v !== undefined) c(v, at); };
const list = (c: Check): Check => (v, at) => { if (!Array.isArray(v)) return fail(at, 'a list'); v.forEach((x, i) => c(x, `${at}[${i + 1}]`)); };
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (fields: Record<string, Check>): Check => (v, at) => {
  if (!isObject(v)) return fail(at, 'an object');
  for (const k in fields) fields[k](v[k], `${at}.${k}`);
};
const map = (c: Check): Check => (v, at) => { if (!isObject(v)) return fail(at, 'an object'); for (const k in v) c(v[k], `${at}.${k}`); };

const term = obj({ months: num, days: num });
const choice = oneOf('low', 'mid', 'up');
const proof = oneOf('none', 'stipulated', 'jury', 'court_after_waiver', 'certified_record_fact_of_conviction');
const enhancement = obj({
  id, catalogId: id, choice: opt(choice), tier: opt(num), victims: opt(num), status: oneOf('imposed', 'punishment_struck', 'dismissed', 'stayed'),
  stepDownTo: opt(str), aggravatorBasis: opt(proof), factProved: opt(bool),
});
const count = obj({
  id, n: num, offenseId: id, optionIndex: opt(num), murderTerm: opt(oneOf('15L', '20L', '25L', 'LWOP', 'DEATH')), manualTerm: opt(term),
  attempt: oneOf('none', 'half', 'murder_unpremeditated', 'murder_premeditated', 'life_offense', 'builtin'), protectedVictim: opt(bool), reduced17b: bool,
  misdemeanorRowId: opt(str), misdemeanorDays: opt(num), conditionalProved: obj({ serious: opt(bool), violent: opt(bool), sexReg: opt(bool) }), choice, upperBasis: proof,
  lowTermFactors: bool, offenseDate: opt(str), mode: oneOf('CS', 'CC', 'STAYED_654', 'FULL_TERM_CS'), mandatoryConsecutive: opt(bool),
  fullTermReason: opt(oneOf('667.6(c)', '667.6(d)', '1170.1(c)', '1170.15')), group654: opt(str), status: oneOf('convicted', 'charged', 'dismissed'),
  prop36Exceptions: obj({ drugQty: opt(bool), sexOffense: opt(bool), armedOrGbiIntent: opt(bool) }), principalOverride: opt(bool),
  enhancements: list(enhancement), calcrim: obj({ added: list(str), removed: list(str) }), notes: opt(str),
});
const prior = obj({
  id, section: str, date: opt(str), isStrike: bool, isSeriousOrViolent: bool, isSuperStrike: bool, juvenile: bool, proceedingGroup: str, allege667a: bool,
  sb1393Dismissed: bool, allege6675a: bool, allege6675b: bool, romeroCountIds: list(str), notEstablishedFor1170h: bool,
});
const scenario = obj({
  id, name: str, sentencingDate: opt(str), dob: opt(str), priorPc290: bool, finding186_11: opt(bool), priors: list(prior), counts: list(count),
  custody: obj({ mode: oneOf('dates', 'days'), periods: list(obj({ from: str, to: opt(str) })), days: list(num), preOct2011: opt(bool), rateOverride: opt(num) }),
  factors: obj({ aggravating: list(str), mitigating: list(str), lowTerm: list(str), mit1385c: list(str), notes: str, proof: opt(map(proof)) }),
  instructions: obj({ extra: list(str) }), release: obj({ cdcrGroup: oneOf('A1', 'M', 'F'), showProjection: bool }), mandatorySupervision: opt(term), updatedAt: str,
});
const caseShape = obj({ id, last: str, first: str, middle: opt(str), caseNo: opt(str), status: oneOf('Open', 'Closed'), createdAt: str, scenarios: list(scenario), activeScenarioId: str });

/** Throws with a readable message, or returns the cases. */
export function checkCases(v: unknown): Case[] {
  try { list(caseShape)(v, 'cases'); } catch (e) {
    throw new Error(e instanceof BadShape ? `This file is damaged or was edited: ${e.message}.` : String(e));
  }
  const cases = v as Case[];
  if (new Set(cases.map(c => c.id)).size < cases.length) throw new Error('This file is damaged: two cases have the same id.');
  for (const c of cases) {
    if (!c.scenarios.some(s => s.id === c.activeScenarioId)) throw new Error('This file is damaged: a case has no active scenario.');
    for (const s of c.scenarios) for (const k of s.counts) {
      if (!offenseById.has(k.offenseId)) throw new Error(`This file uses a charge this version doesn't have (${k.offenseId}).`);
      for (const e of k.enhancements) for (const x of [e.catalogId, e.stepDownTo]) if (x && !enhancementById.has(x)) throw new Error(`This file uses an enhancement this version doesn't have (${x}).`);
    }
  }
  return cases;
}
