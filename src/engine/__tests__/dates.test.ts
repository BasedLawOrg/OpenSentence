import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as dates from '../dates';
import { TIERS, tierFor } from '../credits';

// Run Open P.C.'s own code beside the port, so any drift fails here.
const page = fs.readFileSync('vendor/OpenPC/OpenPC.html', 'utf8');
const slice = (from: string, to: string) => page.slice(page.indexOf(from), page.indexOf(to, page.indexOf(from)));
const original = new Function(
  slice('const TIERS = [', '/* Rate to use when a charge') + slice('const DateMath = {', '/* ====') +
  '; return { DateMath, courtHolidays, holidayYearNote, HOLIDAY_ALERTS, TIERS, tierFor };')() as typeof dates & { TIERS: typeof TIERS; tierFor: typeof tierFor };
const D = dates.DateMath, O = original.DateMath;

describe('dates.ts matches Open P.C.', () => {
  it('holidays, 1990-2060', () => {
    for (let y = 1990; y <= 2060; y++) {
      expect([...dates.courtHolidays(y)], String(y)).toEqual([...original.courtHolidays(y)]);
      expect(dates.holidayYearNote(y)).toBe(original.holidayYearNote(y));
    }
    expect(dates.HOLIDAY_ALERTS).toEqual(original.HOLIDAY_ALERTS);
  });
  it('date arithmetic', () => {
    for (let i = 0; i < 800; i += 3) {
      const d = new Date(2024, 0, 1 + i), n = i % 40;
      for (const f of ['addDays', 'addMonths', 'addCourtDays', 'subCourtDays', 'addHoursSkippingSundaysHolidays'] as const) expect(D[f](d, n), f).toEqual(O[f](d, n));
      expect(D.addYMD(d, i % 9, i % 12, n)).toEqual(O.addYMD(d, i % 9, i % 12, n));
      expect(D.rollForward(d)).toEqual(O.rollForward(d));
      expect(D.rollBack(d)).toEqual(O.rollBack(d));
    }
  });
  it('known results', () => {
    const iso = (d: Date) => D.iso(d);
    expect(iso(D.addMonths(new Date(2024, 0, 31), 1))).toBe('2024-02-29');
    expect(D.parse('2026-02-30')).toBeNull();
    expect(D.parse('0002-06-21')).toBeNull();
    expect(D.diffDays(new Date(2026, 2, 1), new Date(2026, 3, 1))).toBe(31);   // across the DST change
    expect(dates.courtHolidays(2027).has('2027-04-09')).toBe(true);
    expect(dates.courtHolidays(2027).has('2027-03-31')).toBe(false);
  });
});

describe('custody tiers match Open P.C.', () => {
  it('same rates, labels, notes and credit', () => {
    expect(TIERS.map(({ credit: _, ...t }) => t)).toEqual(original.TIERS.map(({ credit: _, ...t }) => t));
    TIERS.forEach((t, i) => { for (let a = 0; a <= 1500; a++) expect(t.credit(a)).toBe(original.TIERS[i].credit(a)); });
  });
  it('known results', () => {
    expect(tierFor(0.15).credit(101)).toBe(15);
    expect(tierFor(0.5).credit(8)).toBe(8);
    expect(tierFor(0.5).credit(9)).toBe(8);
  });
});
