// Ported from Open P.C. (vendor/OpenPC/OpenPC.html); only types were added.
// dates.test.ts compares every function against the original. Fix bugs upstream, then re-port.

export const DateMath = {
  /* Years outside 1900–2199 are treated as not-yet-entered: Chrome reports
     values like "0002-06-21" while a year is being typed, and new Date()
     would read years 0–99 as 1900–1999. */
  parse(iso: string | null | undefined): Date | null {
    if (!iso) return null;
    const p = String(iso).split('-').map(Number);
    if (p.length !== 3 || !p.every(Number.isInteger)) return null;
    if (p[0] < 1900 || p[0] > 2199) return null;
    const d = new Date(p[0], p[1]-1, p[2]);
    return d.getMonth() === p[1]-1 ? d : null;
  },
  iso(d: Date): string {
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  },
  today(): Date {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  },
  fmtLong(d: Date): string {
    return d.toLocaleDateString(undefined, { weekday:'short', year:'numeric', month:'short', day:'numeric' });
  },
  fmtShort(d: Date): string {
    return d.toLocaleDateString(undefined, { month:'2-digit', day:'2-digit', year:'numeric' });
  },
  addDays(d: Date, n: number): Date {
    const r = new Date(d);
    r.setDate(r.getDate() + n);
    return r;
  },
  addMonths(d: Date, m: number): Date {
    const day = d.getDate();
    const r = new Date(d.getFullYear(), d.getMonth() + m, 1);
    const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
    r.setDate(Math.min(day, last));
    return r;
  },
  addYMD(d: Date, y: number, m: number, dd: number): Date {
    return this.addDays(this.addMonths(d, y*12 + m), dd);
  },
  diffDays(a: Date, b: Date): number {
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  },
  isWeekend(d: Date): boolean {
    return d.getDay() === 0 || d.getDay() === 6;
  },
  isHoliday(d: Date): boolean {
    return courtHolidays(d.getFullYear()).has(this.iso(d));
  },
  isCourtDay(d: Date): boolean {
    return !this.isWeekend(d) && !this.isHoliday(d);
  },
  rollForward(d: Date): Date {
    let r = new Date(d);
    while (!this.isCourtDay(r)) r = this.addDays(r, 1);
    return r;
  },
  addCourtDays(d: Date, n: number): Date {
    let r = new Date(d), count = 0;
    while (count < n){
      r = this.addDays(r, 1);
      if (this.isCourtDay(r)) count++;
    }
    return r;
  },
  /* "At least n court days before" a hearing: count back, excluding the hearing day (CCP 12c). */
  subCourtDays(d: Date, n: number): Date {
    let r = new Date(d), count = 0;
    while (count < n){
      r = this.addDays(r, -1);
      if (this.isCourtDay(r)) count++;
    }
    return r;
  },
  rollBack(d: Date): Date {
    let r = new Date(d);
    while (!this.isCourtDay(r)) r = this.addDays(r, -1);
    return r;
  },
  /* PC 825(a)(1): n hours after `start`, not counting any time on Sundays or court holidays. */
  addHoursSkippingSundaysHolidays(start: Date, n: number): Date {
    let cur = new Date(start), left = n * 3600000;
    while (left > 0){
      const midnight = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1);
      if (cur.getDay() === 0 || this.isHoliday(cur)){ cur = midnight; continue; }
      const step = Math.min(left, midnight.getTime() - cur.getTime());
      cur = new Date(cur.getTime() + step);
      left -= step;
    }
    return cur;
  },
  fmtTime(d: Date): string {
    return d.toLocaleTimeString(undefined, { hour:'numeric', minute:'2-digit' });
  }
};

/* CA judicial holidays (CCP 135 / Gov. Code 6700), computed per year from
   current law. CCP 135 lets the Judicial Council designate another day when a
   holiday falls on a weekend; it has used the preceding Friday for Saturday
   holidays and the following Monday for Sunday ones, so that's the rule here.
   CCP 135 excludes Lunar New Year, Diwali, Genocide Remembrance Day, Admission
   Day and Columbus Day, and makes the day after Thanksgiving a holiday.
   HOLIDAYS_CHECKED: years compared line by line against the Judicial
   Council's published schedule (courts.ca.gov/about/court-holidays). Where
   that schedule departs from the statutory date, HOLIDAY_OVERRIDES follows
   the court calendar and HOLIDAY_ALERTS warns on both dates. */
export const HOLIDAYS_CHECKED = { from: 2026, to: 2027, on: '2026-11-27' };
const FARMWORKERS_2027 = 'Farmworkers Day 2027: Gov. Code 6700 sets March 31 (a Wednesday), and CCP 135 makes it a judicial holiday; CCP 135 lets the Judicial Council move only holidays that fall on a weekend. Yet the Council\'s 2027 calendar closes courts Friday, April 9 instead. This calculator follows the court calendar. Don\'t let a filing deadline land on either date without confirming with the court.';
export const HOLIDAY_OVERRIDES: Record<number, { remove: string[]; add: Record<string, string> }> = {
  2027: { remove: ['2027-03-31'], add: { '2027-04-09': 'Farmworkers Day (formerly Cesar Chavez Day)' } }
};
export const HOLIDAY_ALERTS: Record<string, string> = {
  '2027-03-31': FARMWORKERS_2027, '2027-04-09': FARMWORKERS_2027,
  '2027-12-31': 'Friday, Dec. 31, 2027 is treated as the observed New Year’s Day because Jan. 1, 2028 is a Saturday. Under CCP 135 that’s the Judicial Council’s call, and its 2027 schedule doesn’t list the date. Confirm with the court.'
};

/* Caveat for a year whose holidays haven't been checked against a
   published Judicial Council schedule. */
export function holidayYearNote(year: number): string {
  if (year < HOLIDAYS_CHECKED.from)
    return 'Holidays for ' + year + ' use today’s holiday list. Earlier years may differ (Juneteenth, for example, is a recent addition). Check that year’s court calendar.';
  if (year > HOLIDAYS_CHECKED.to)
    return 'Holidays for ' + year + ' are computed from the statute. The Judicial Council schedule for that year wasn’t published when this was checked (' + HOLIDAYS_CHECKED.on + ').';
  return '';
}

const holidayCache: Record<number, Map<string, string>> = {};
export function courtHolidays(year: number): Map<string, string> {
  if (holidayCache[year]) return holidayCache[year];
  const map = new Map<string, string>();
  const add = (d: Date, name: string) => {
    map.set(DateMath.iso(d), name);
    const shift = d.getDay() === 0 ? 1 : d.getDay() === 6 ? -1 : 0;
    const obs = DateMath.addDays(d, shift);
    if (shift && obs.getFullYear() === year) map.set(DateMath.iso(obs), name + ' (observed)');
  };
  /* Next year's New Year's Day on a Saturday is observed Dec 31 of this year. */
  if (new Date(year + 1, 0, 1).getDay() === 6) map.set(DateMath.iso(new Date(year, 11, 31)), 'New Year’s Day (observed)');
  const nth = (month: number, dow: number, n: number) => {
    const first = new Date(year, month, 1);
    const offset = (dow - first.getDay() + 7) % 7;
    return new Date(year, month, 1 + offset + (n-1)*7);
  };
  const lastDow = (month: number, dow: number) => {
    const last = new Date(year, month + 1, 0);
    const offset = (last.getDay() - dow + 7) % 7;
    return new Date(year, month + 1, -offset);
  };
  add(new Date(year, 0, 1),  'New Year’s Day');
  add(nth(0, 1, 3),          'Martin Luther King Jr. Day');
  add(new Date(year, 1, 12), 'Lincoln’s Birthday');
  add(nth(1, 1, 3),          'Presidents’ Day');
  add(new Date(year, 2, 31), year >= 2026 ? 'Farmworkers Day (formerly Cesar Chavez Day)' : 'Cesar Chavez Day');
  add(lastDow(4, 1),         'Memorial Day');
  add(new Date(year, 5, 19), 'Juneteenth');
  add(new Date(year, 6, 4),  'Independence Day');
  add(nth(8, 1, 1),          'Labor Day');
  add(nth(8, 5, 4),          'Native American Day');
  add(new Date(year, 10, 11),'Veterans Day');
  const tg = nth(10, 4, 4);
  add(tg, 'Thanksgiving Day');
  add(DateMath.addDays(tg, 1), 'Day after Thanksgiving');
  add(new Date(year, 11, 25),'Christmas Day');
  const ov = HOLIDAY_OVERRIDES[year];
  if (ov){
    ov.remove.forEach(iso => map.delete(iso));
    for (const iso in ov.add) map.set(iso, ov.add[iso]);
  }
  holidayCache[year] = map;
  return map;
}
