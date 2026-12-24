/*
 * Dates for the calendar views, as pure functions. Weeks start on Monday. Everything works in local time.
 */

export const DAY = 86_400_000;

export function startOfDay(ms: number): number {
  const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime();
}
export function addDays(ms: number, n: number): number {
  const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime();
}
/** "2026-12-03", for grouping by day. */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Monday of the week that holds `ms`. */
export function startOfWeek(ms: number): number {
  const d = new Date(startOfDay(ms));
  return addDays(d.getTime(), -((d.getDay() + 6) % 7));
}
/** The 7 days of that week, Monday first. */
export const weekDays = (ms: number) => Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(ms), i));

/** Whole weeks covering the month of `ms`: 4 to 6 rows of 7 days, each marked in or out of the month. */
export function monthGrid(ms: number): { day: number; inMonth: boolean }[][] {
  const d = new Date(ms);
  const first = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getTime();
  const weeks: { day: number; inMonth: boolean }[][] = [];
  for (let w = startOfWeek(first); w <= last; w = addDays(w, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => {
      const day = addDays(w, i);
      return { day, inMonth: new Date(day).getMonth() === d.getMonth() };
    }));
  }
  return weeks;
}

export function addMonths(ms: number, n: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime();
}

/** Tasks with a due date, grouped by day and sorted by time. */
export function byDay<T extends { due: number | null }>(tasks: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const t of tasks) {
    if (t.due == null) continue;
    const k = dayKey(t.due);
    const list = out.get(k);
    if (list) list.push(t); else out.set(k, [t]);
  }
  for (const list of out.values()) list.sort((a, b) => a.due! - b.due!);
  return out;
}

/** A due time on `day` for something typed on that day: its own time if it has one, otherwise 9 am. */
export function dueOnDay(day: number, parsedDue: number | null, parsedHasTime: boolean): number {
  if (parsedDue != null && parsedHasTime) {
    const t = new Date(parsedDue);
    const d = new Date(day); d.setHours(t.getHours(), t.getMinutes(), 0, 0);
    return d.getTime();
  }
  const d = new Date(day); d.setHours(9, 0, 0, 0);
  return d.getTime();
}

/** "2026-12-24" from a date field, as that day's start; null until it's a whole, sensible date. */
export function readDay(typed: string): number | null {
  const m = typed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m || Number(m[1]) < 2000 || Number(m[1]) > 2100) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d.getTime() : null;
}
