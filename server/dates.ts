/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Reads dates the way people type them in spreadsheets, day first as written
 * in Nigeria. Used by both import wizards so they accept the same formats.
 */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export interface ReadDate {
  /** yyyy-mm-dd, or null when the text is not a date */
  date: string | null;
  /** How the text was read, when that is worth telling the person */
  note?: string;
}

function make(y: number, m: number, d: number): string | null {
  if (y < 100) y += y < 70 ? 2000 : 1900;
  if (y < 1950 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

const monthOf = (word: string) => {
  const w = word.toLowerCase().replace(/\.$/, '');
  if (w.length < 3) return -1;
  const i = MONTHS.indexOf(w.slice(0, 3));
  // "sept" is common; anything else must be a real month name or its start
  return i >= 0 && ('january february march april may june july august september october november december'.split(' ')[i].startsWith(w) || w === 'sept') ? i + 1 : -1;
};

export function readDate(raw: string): ReadDate {
  let s = String(raw ?? '').trim();
  if (!s) return { date: null };
  // Drop a time part ("2024-03-15 10:00", "15/03/2024 9:30 AM") and a weekday ("Fri, 15 Mar 2024")
  s = s.replace(/[T\s]+\d{1,2}:\d{2}(:\d{2})?(\.\d+)?\s*(am|pm)?\s*(z|[+-]\d{2}:?\d{2})?$/i, '').trim();
  s = s.replace(/^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\.?,?\s+/i, '');
  const t = s.toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  let m: RegExpMatchArray | null;

  // 2024-03-15, 2024/3/15
  if ((m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) return { date: make(+m[1], +m[2], +m[3]) };

  // 15/03/2024, 15-03-24, 15.3.2024 (day first; month first only when the day cannot be a month)
  if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/))) {
    const [a, b, y] = [+m[1], +m[2], +m[3]];
    if (a <= 12 && b > 12) {
      const date = make(y, a, b);
      return date ? { date, note: 'read as month/day/year' } : { date: null };
    }
    return { date: make(y, b, a) };
  }

  // 15 Mar 2024, 15th March 2024, 15th of March 2024, 15-Mar-2024, 15-Mar-24
  if ((m = t.match(/^(\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?[\s-]+([a-z]+\.?)[\s-]+(\d{2}|\d{4})$/))) {
    const mo = monthOf(m[2]);
    if (mo > 0) return { date: make(+m[3], mo, +m[1]) };
  }

  // March 15 2024, Mar 15th 2024
  if ((m = t.match(/^([a-z]+\.?)[\s-]+(\d{1,2})(?:st|nd|rd|th)?[\s-]+(\d{4})$/))) {
    const mo = monthOf(m[1]);
    if (mo > 0) return { date: make(+m[3], mo, +m[2]) };
  }

  // March 2024, Mar-24, 03/2024: no day, so the 1st of the month
  if ((m = t.match(/^([a-z]+\.?)[\s-]+(\d{2}|\d{4})$/))) {
    const mo = monthOf(m[1]);
    if (mo > 0) {
      const date = make(+m[2], mo, 1);
      return date ? { date, note: 'given without a day, so the 1st of the month was used' } : { date: null };
    }
  }
  if ((m = t.match(/^(\d{1,2})[-/.](\d{4})$/)) && +m[1] >= 1 && +m[1] <= 12) {
    const date = make(+m[2], +m[1], 1);
    return date ? { date, note: 'given without a day, so the 1st of the month was used' } : { date: null };
  }

  // Excel date number (days since 1899-12-30), e.g. 45366
  if (/^\d{5}(\.\d+)?$/.test(t) && +t > 20000 && +t < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 86400000);
    return { date: d.toISOString().slice(0, 10), note: 'converted from an Excel date number' };
  }

  return { date: null };
}
