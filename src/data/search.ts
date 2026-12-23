import { OFFENSES, type Offense } from './openpc';

const CHARGES = OFFENSES.filter(o => o.severity === 'F' || o.severity === 'M');
const CODES = new Set(OFFENSES.map(o => o.code.toLowerCase()));
/** "245(a)(1)" and "245a1" both become "245a1". Dots stay: 288.5 is not 2885. */
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]/g, '');
const indexed = CHARGES.map((o, i) => ({ o, i, key: key(o.section), words: `${o.desc} ${o.code}`.toLowerCase() }));

export interface ChargeHit { offense: Offense; attempt: boolean }

/** Finds felony and misdemeanor rows by section ("245a1", "hs 11352"), words ("robbery"), or both. "664/187" asks for the attempt. */
export function searchCharges(query: string, limit = 40): ChargeHit[] {
  let q = query.trim().toLowerCase(), attempt = false;
  const lead = /^(?:pc\s*)?664\s*(?:\([a-f]\))?\s*[/\-, ]\s*(?=\S)/.exec(q), tail = /\s*\/\s*(?:pc\s*)?664$/.exec(q);
  if (lead) { attempt = true; q = q.slice(lead[0].length); } else if (tail) { attempt = true; q = q.slice(0, tail.index); }
  let code = '', section = '';
  const words: string[] = [];
  for (let t of q.split(/\s+/).filter(Boolean)) {
    const glued = /^([a-z]{2})\.?(\d.*)$/.exec(t);
    if (glued && CODES.has(glued[1])) { code = glued[1]; t = glued[2]; }
    if (!section && !code && CODES.has(t)) code = t;
    else if (!section && /^\d/.test(t)) section = key(t);
    // "245 (a)(1)": a subdivision typed after a space.
    else if (section && /^\(/.test(t)) section += key(t);
    else words.push(t);
  }
  if (!code && !section && !words.length) return [];
  const hits: { o: Offense; i: number; rank: number }[] = [];
  for (const x of indexed) {
    if (code && x.o.code.toLowerCase() !== code) continue;
    if (section && !x.key.startsWith(section)) continue;
    if (!words.every(w => x.words.includes(w))) continue;
    const next = x.key[section.length];
    // Exact section, then its subdivisions, then longer numbers (24 -> 245).
    const rank = !section || !next ? 0 : /[a-z]/.test(next) || (/\d$/.test(section) === false) ? 1 : 2;
    hits.push({ ...x, rank: rank * 2 + (x.o.code === 'PC' ? 0 : 1) });
  }
  // Rows of one section stay together, felony first, so a wobbler shows both.
  hits.sort((a, b) => a.rank - b.rank || a.o.code.localeCompare(b.o.code) || a.o.section.localeCompare(b.o.section, 'en', { numeric: true })
    || a.o.severity.localeCompare(b.o.severity) || a.i - b.i);
  return hits.slice(0, limit).map(h => ({ offense: h.o, attempt }));
}
