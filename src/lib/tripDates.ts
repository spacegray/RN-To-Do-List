/* The dates typed for a trip ("Feb 20 - 27", "2/20 to 3/1"), as days, and which docs the shelf shows. Pure functions. */
import { readForm, type NoteForm } from './noteForm.ts';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const M = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
const D = '(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)';
const Y = '(?:,?\\s*(20\\d{2}))?';
const TO = '\\s*(?:-|–|—|to|through|until|thru)\\s*';
const DAY = '(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\\.?,?\\s*)?';
const WORDS = new RegExp(`${M}\\s*${D}${Y}(?:${TO}${DAY}(?:${M}\\s*)?${D}${Y})?`, 'i');
const TURNED = new RegExp(`(?<!\\d)${D}\\s*${M}${Y}(?:${TO}${DAY}${D}\\s*${M}${Y})?`, 'i');
const SLASH = /(?<!\d)(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?!\d)(?:\s*(?:-|–|—|to|through|until|thru)\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?!\d))?/;
const ISO = /(20\d{2})-(\d{2})-(\d{2})(?:\s*(?:-|–|—|to)\s*(20\d{2})-(\d{2})-(\d{2}))?/;

type Part = { y?: number; m: number; d: number };
const num = (v: string | undefined) => (v ? Number(v) : undefined);
const mon = (v: string) => MONTHS.indexOf(v.toLowerCase());
const year = (v: string | undefined) => (v ? (v.length === 2 ? 2000 + Number(v) : Number(v)) : undefined);
const at = (p: Part, y: number) => { const t = new Date(y, p.m, p.d); return t.getMonth() === p.m && t.getDate() === p.d ? t.getTime() : null; };

/** The first and last day. Without a year, it's the first one that isn't long before `from` (when the trip was written down). */
export function tripDates(text: string, from: number): { start: number; end: number } | null {
  let a: Part | null = null;
  let b: Part | null = null;
  let m = ISO.exec(text);
  if (m) { a = { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) }; if (m[4]) b = { y: Number(m[4]), m: Number(m[5]) - 1, d: Number(m[6]) }; }
  else if ((m = WORDS.exec(text))) { a = { m: mon(m[1]), d: Number(m[2]), y: num(m[3]) }; if (m[5]) b = { m: m[4] ? mon(m[4]) : a.m, d: Number(m[5]), y: num(m[6]) }; }
  else if ((m = TURNED.exec(text))) { a = { d: Number(m[1]), m: mon(m[2]), y: num(m[3]) }; if (m[4]) b = { d: Number(m[4]), m: mon(m[5]), y: num(m[6]) }; }
  else if ((m = SLASH.exec(text))) { a = { m: Number(m[1]) - 1, d: Number(m[2]), y: year(m[3]) }; if (m[4]) b = { m: Number(m[4]) - 1, d: Number(m[5]), y: year(m[6]) }; }
  if (!a) return null;
  const over = !!b && (b.m < a.m || (b.m === a.m && b.d < a.d)); // Dec 30 to Jan 2
  let y = a.y ?? (b?.y != null ? b.y - (over ? 1 : 0) : undefined);
  if (y == null) {
    y = new Date(from).getFullYear();
    const guess = at(a, y);
    if (guess != null && guess < from - 60 * 86400000) y++;
  }
  const start = at(a, y);
  if (start == null) return null;
  const end = b ? at(b, b.y ?? y + (over ? 1 : 0)) : start;
  return { start, end: end != null && end >= start ? end : start };
}

type Doc = { id: string; title: string; body: string; form?: unknown; createdAt: number; updatedAt: number };
export type Trip<T> = { doc: T; form: NoteForm; dates: { start: number; end: number } | null };
/** Trips still to come (soonest first, then those without dates), and the docs changed last that aren't among them. */
export function shelfDocs<T extends Doc>(notes: T[], today: number): { trips: Trip<T>[]; recent: { doc: T; form: NoteForm }[] } {
  const docs = notes.flatMap((doc) => { const form = doc.form ? readForm(doc.form, doc.body) : null; return form ? [{ doc, form }] : []; });
  const trips = docs.filter((x) => x.form.k === 'itinerary')
    .map((x) => ({ ...x, dates: tripDates(x.form.a[1], x.doc.createdAt) }))
    .filter((x) => !x.dates || x.dates.end >= today)
    .sort((x, y) => (x.dates?.start ?? Infinity) - (y.dates?.start ?? Infinity) || y.doc.updatedAt - x.doc.updatedAt)
    .slice(0, 3);
  const shown = new Set(trips.map((x) => x.doc.id));
  return { trips, recent: docs.filter((x) => !shown.has(x.doc.id)).sort((x, y) => y.doc.updatedAt - x.doc.updatedAt).slice(0, 4) };
}

/** The notes and docs changed last, without the ones in `shown`. */
export const recentFiles = <T extends { id: string; updatedAt: number }>(notes: T[], shown: string[], most = 4): T[] =>
  notes.filter((n) => !shown.includes(n.id)).sort((x, y) => y.updatedAt - x.updatedAt).slice(0, most);

/** "Today", "Tomorrow", "In 12 days", or "Now" while it's on. */
export function untilTrip(d: { start: number; end: number }, today: number): string {
  const days = Math.round((d.start - today) / 86400000);
  return days < 0 || (days === 0 && d.end > d.start) ? 'Now' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
}
