import { ALIASES, NO_ROW } from './aliases';
import { OFFENSES, type Offense } from './openpc';

const CHARGES = OFFENSES.filter(o => o.severity === 'F' || o.severity === 'M');
const CODES = new Set(OFFENSES.map(o => o.code.toLowerCase()));
/** "245(a)(1)" and "245a1" both become "245a1". Dots stay: 288.5 is not 2885. */
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]/g, '');
const indexed = CHARGES.map((o, i) => ({ o, i, key: key(o.section), words: `${o.desc} ${o.code}`.toLowerCase() }));

type Row = (typeof indexed)[number];
const ENHANCEMENT_KEYS = OFFENSES.filter(o => o.severity === 'E').map(o => key(o.section));

/** `note` says why a row answers a section other than its own. */
export interface ChargeHit { offense: Offense; attempt: boolean; note?: string }

/** Is `k` the section `base` or one of its subdivisions? 288.5 and 2885 are not part of 288. */
const within = (k: string, base: string) => k.startsWith(base) && (k.length === base.length || !/\d$/.test(base) || /[a-z]/.test(k[base.length]));
/** Rows for an alias target: a row id, or a section with whatever subdivision was typed after the alias, if that exists. */
function targets(to: string, rest: string, code: string): Row[] {
  if (to.includes('-')) return indexed.filter(x => x.o.id === to);
  const rows = (base: string) => indexed.filter(x => x.o.code === code && within(x.key, base));
  const exact = rest ? rows(to + rest) : [];
  return exact.length ? exact : rows(to);
}

interface Parsed { attempt: boolean; code: string; section: string; raw: string; words: string[] }

function parse(query: string): Parsed {
  let q = query.trim().toLowerCase(), attempt = false;
  const lead = /^(?:pc\s*)?664\s*(?:\([a-f]\))?\s*[/\-, ]\s*(?=\S)/.exec(q), tail = /\s*\/\s*(?:pc\s*)?664$/.exec(q);
  if (lead) { attempt = true; q = q.slice(lead[0].length); } else if (tail) { attempt = true; q = q.slice(0, tail.index); }
  let code = '', section = '', raw = '';
  const words: string[] = [];
  for (let t of q.split(/\s+/).filter(Boolean)) {
    const glued = /^([a-z]{2})\.?(\d.*)$/.exec(t);
    if (glued && CODES.has(glued[1])) { code = glued[1]; t = glued[2]; }
    if (!section && !code && CODES.has(t)) code = t;
    else if (!section && /^\d/.test(t)) { section = key(t); raw = t; }
    // "245 (a)(1)": a subdivision typed after a space.
    else if (section && /^\(/.test(t)) { section += key(t); raw += t; }
    else words.push(t);
  }
  return { attempt, code, section, raw, words };
}

/** What to say when a cited section has no usable row. */
export function noRowText(query: string): string | null {
  const { code, section } = parse(query);
  return NO_ROW.find(n => section && within(section, n.from) && (!code || n.code.toLowerCase() === code))?.text ?? null;
}

/** Finds felony and misdemeanor rows by section ("245a1", "hs 11352"), words ("robbery"), or both. "664/187" asks for the attempt.
 *  Sections Open P.C. files elsewhere ("212.5(c)") come from aliases.ts, with a note. */
export function searchCharges(query: string, limit = 40): ChargeHit[] {
  const { attempt, code, section, raw, words } = parse(query);
  if (!code && !section && !words.length) return [];
  const worded = (x: Row) => words.every(w => x.words.includes(w));
  const hits: { o: Offense; i: number; rank: number; attempt: boolean; note?: string }[] = [];
  for (const x of indexed) {
    if (code && x.o.code.toLowerCase() !== code) continue;
    if (section && !x.key.startsWith(section)) continue;
    if (!worded(x)) continue;
    const next = x.key[section.length];
    // Exact section, then its subdivisions, then longer numbers (24 -> 245).
    const rank = !section || !next ? 0 : /[a-z]/.test(next) || (/\d$/.test(section) === false) ? 1 : 2;
    hits.push({ ...x, attempt, rank: rank * 2 + (x.o.code === 'PC' ? 0 : 1) });
  }
  // An alias outranks another code's section of the same number (Labor Code 212), but not the Penal Code's own rows.
  const own = hits.some(h => h.o.code === 'PC' && h.rank < 4);
  if (section) for (const al of ALIASES) {
    if (code && al.code.toLowerCase() !== code) continue;
    // "288(a)" is lewd act, not old section 288a.
    if (al.from === '288a' && !raw.startsWith('288a')) continue;
    const full = within(section, al.from);
    if (!full && !(section.length > 2 && al.from.startsWith(section))) continue;
    for (const to of al.to) for (const x of targets(to, full ? section.slice(al.from.length) : '', al.code))
      if (worded(x) && !hits.some(h => h.o === x.o && h.rank < 4)) hits.push({ ...x, attempt: attempt || !!al.attempt, rank: own ? 3.5 : 0.5, note: al.note });
  }
  if (!hits.length && section && !noRowText(query) && !ENHANCEMENT_KEYS.some(k => k.startsWith(section))) hits.push(...nearest(section, code, worded, attempt));
  // Rows of one section stay together, felony first, so a wobbler shows both.
  hits.sort((a, b) => a.rank - b.rank || a.o.code.localeCompare(b.o.code) || a.o.section.localeCompare(b.o.section, 'en', { numeric: true })
    || a.o.severity.localeCompare(b.o.severity) || a.i - b.i);
  return hits.slice(0, limit).map(h => ({ offense: h.o, attempt: h.attempt, ...(h.note ? { note: h.note } : {}) }));
}

/** Nothing matched: the same section in another code ("PC 2800.2"), or with the last subdivisions dropped ("25850(c)(6)"). */
function nearest(section: string, code: string, worded: (x: Row) => boolean, attempt: boolean) {
  for (let s = section; s; s = /\d+(\.\d+)?$/.test(s) && /^[\d.]+$/.test(s) ? '' : s.replace(/([a-z]+|\d+)$/, '')) {
    const rows = indexed.filter(x => within(x.key, s) && worded(x)), same = rows.filter(x => !code || x.o.code.toLowerCase() === code);
    const found = same.length ? same : rows;
    if (found.length) return found.map(x => ({ ...x, attempt, rank: 0, note: same.length ? 'closest match, so check the term' : `listed under ${x.o.code}` }));
  }
  return [];
}
