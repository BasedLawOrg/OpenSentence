import type { Punishment } from '../engine/types';

const YEARS = 12;

/** Turn an Open P.C. `sentence` string into a Punishment, or null if it isn't recognized. */
export function parsePunishment(raw: string, severity: 'F' | 'M'): Punishment | null {
  const s = raw.trim();
  return severity === 'M' ? misdemeanor(s) : felony(s);
}

function felony(s: string): Punishment | null {
  if (s === 'LIFE') return { kind: 'indeterminate', minYears: 7 };              // PC 3046
  if (s === 'LIFE W/O PAROLE') return { kind: 'lwop' };
  // In every "DEATH OR LIFE" row (PC 37, 128, 187, 219, 4500), life means life without parole.
  if (s === 'DEATH OR LIFE') return options([['Death', { kind: 'death' }], ['Life without parole', { kind: 'lwop' }]]);
  let m = /^(\d+) YRS TO LIFE$/.exec(s);
  if (m) return { kind: 'indeterminate', minYears: +m[1] };

  const alt = / OR ([JF])$/.exec(s);
  const core = alt ? s.slice(0, alt.index) : s;
  const flags = alt ? (alt[1] === 'J' ? { jailAlt: true } : { fineAlt: true }) : {};

  m = /^(\d+)( MO)?,(\d+),(\d+) (YRS|MO)$/.exec(core);
  if (m) {
    const unit = m[5] === 'YRS' ? YEARS : 1;
    return { kind: 'triad', low: +m[1] * (m[2] ? 1 : unit), mid: +m[3] * unit, up: +m[4] * unit, ...flags };
  }
  if (core === '1 YR 1 DA') return { kind: 'fixed', term: { months: 12, days: 1 }, ...flags };
  // Maximums and ranges: shown as-is, and the attorney enters the term.
  if (/^(5 YRS|2-5 YRS|NOT EXC 1 YR|180-365 DA JAIL)$/.test(core)) return { kind: 'manual', raw: s };

  const parts = s.split(/ OR (?=\d|LIFE)/);
  if (parts.length > 1) {
    const list: [string, Punishment][] = [];
    for (const part of parts) {
      const d = /^(.*?) \((1ST|2ND) DEG\)$/.exec(part);
      const p = felony(d ? d[1] : part);
      if (!p) return null;
      list.push([d ? (d[2] === '1ST' ? 'First degree' : 'Second degree') : part, p]);
    }
    return options(list);
  }
  return null;
}

function options(list: [string, Punishment][]): Punishment {
  return { kind: 'options', options: list.map(([label, p]) => ({ label, p })) };
}

function misdemeanor(s: string): Punishment | null {
  if (s === 'FINE') return { kind: 'misdemeanor', maxDays: 0, fineAlt: true };
  // PC 18.5(a): a misdemeanor maximum of one year means 364 days.
  if (s === 'NOT EXC 1 YR OR J') return { kind: 'misdemeanor', maxDays: 364, capped185: true };
  if (s === '30 DA-24 MO JAIL') return { kind: 'manual', raw: s };
  const m = /^(?:\d+-)?(\d+) DA JAIL( OR F| AND F)?$/.exec(s);
  if (!m) return null;
  const max = +m[1];
  return {
    kind: 'misdemeanor', maxDays: max === 365 ? 364 : max,
    ...(max === 365 ? { capped185: true } : {}), ...(m[2] === ' OR F' ? { fineAlt: true } : {}),
  };
}
