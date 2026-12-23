/*
 * Note templates: a trip budget, expenses, home bills, a split bill and an itinerary. A template is an ordinary note with
 * labeled boxes. `form` holds what's in the boxes, and the note's `body` always holds the same thing as readable text, so
 * search, previews, exports and versions of the app that don't know templates keep working.
 *
 * `h` is a fingerprint of that text, as with formatting: if something else changed the text, the boxes no longer match it
 * and the note is shown as plain text, never with stale boxes.
 *
 * Pure functions, no React Native imports: they run under `node --test`. Money is added up in whole cents.
 */

import { fingerprint, type FormatLine, type NoteFormat } from './noteFormat.ts';

export const KINDS = ['trip', 'basic', 'home', 'split', 'itinerary'] as const;
export type Kind = (typeof KINDS)[number];
/** A line of boxes. A tick box holds 'x' or nothing. */
export type Row = string[];
/** `a`: the boxes at the top. `g`: groups of lines, one per day for an itinerary and just one otherwise. */
export type NoteForm = { v: 1; h: string; k: Kind; a: string[]; g: Row[][]; notes: string };

type Box = { label: string; money?: boolean; hint?: string };
export type Column = Box & { check?: boolean };
type Template = {
  name: string; say: string; title: (now: Date) => string;
  about: Box[]; cols: Column[]; start: Row[]; /** what "+ Add" adds */ line: string;
};

const month = (d: Date) => d.toLocaleDateString('en-US', { month: 'long' });
export const TEMPLATES: Record<Kind, Template> = {
  trip: {
    name: 'Trip budget', say: 'Planned and spent, side by side', title: () => 'Trip budget',
    about: [{ label: 'Budget', money: true }, { label: 'Days', money: true }],
    cols: [{ label: 'What' }, { label: 'Planned', money: true }, { label: 'Spent', money: true }],
    start: [['Flights', '', ''], ['Place to stay', '', ''], ['Food', '', ''], ['Getting around', '', ''], ['Things to do', '', '']], line: 'a line',
  },
  basic: {
    name: 'Basic expenses', say: 'What, when and how much', title: (d) => `${month(d)} expenses`,
    about: [{ label: 'Spending limit (optional)', money: true }],
    cols: [{ label: 'Date' }, { label: 'What' }, { label: 'Amount', money: true }],
    start: [['', '', ''], ['', '', ''], ['', '', '']], line: 'a line',
  },
  home: {
    name: 'Home expenses', say: 'Monthly bills to tick off', title: (d) => `Home: ${month(d)}`,
    about: [{ label: 'Money for bills (optional)', money: true }],
    cols: [{ label: 'Paid', check: true }, { label: 'Bill' }, { label: 'Due' }, { label: 'Amount', money: true }],
    start: ['Rent', 'Electricity', 'Water', 'Internet', 'Groceries'].map((b) => ['', b, '', '']), line: 'a bill',
  },
  split: {
    name: 'Split a bill', say: 'Who had what, with tax and tip', title: () => 'Split bill',
    about: [{ label: 'Tax ($)', money: true }, { label: 'Tip (%)', money: true }],
    cols: [{ label: 'Name' }, { label: 'Their items', money: true }],
    start: [['Me', ''], ['', '']], line: 'a person',
  },
  itinerary: {
    name: 'Trip itinerary', say: 'Each day, hour by hour', title: () => 'Trip itinerary',
    about: [{ label: 'Where' }, { label: 'Dates' }],
    cols: [{ label: 'Time' }, { label: 'Plan' }, { label: 'Note', hint: 'Address or details' }],
    start: [['', '', '']], line: 'a plan',
  },
};

export const MAX_LINES = 100; // with the limits below, the text always fits in a synced note
const MAX_FIELD = 200;
const MAX_NOTES = 5000;

// ---- Amounts -----------------------------------------------------------------------------------------------------

/** What's typed, as a number: 1,250.50, $45, 45 €, 1.250,50 and 12,5 all work. Null when it isn't an amount. */
export function parseAmount(typed: string): number | null {
  const s = typed.replace(/[\s$€£¥₹%'’]/g, '').replace(/^[\u2212\u2013]/, '-');
  if (!/^-?[\d.,]*\d[\d.,]*$/.test(s)) return null;
  const sign = s[0] === '-' ? -1 : 1;
  const t = s.replace('-', '');
  const dot = t.lastIndexOf('.');
  const comma = t.lastIndexOf(',');
  const count = (ch: string) => t.split(ch).length - 1;
  // the last separator starts the decimals, unless it can only be grouping thousands
  let point = Math.max(dot, comma);
  if (dot < 0 && comma >= 0 && (count(',') > 1 || /^\d{1,3},\d{3}$/.test(t))) point = -1;
  if (comma < 0 && count('.') > 1) point = -1;
  const whole = point < 0 ? t : t.slice(0, point);
  const part = point < 0 ? '' : t.slice(point + 1);
  if (/[.,]/.test(whole) && !/^\d{1,3}(,\d{3})+$|^\d{1,3}(\.\d{3})+$/.test(whole)) return null;
  if (point >= 0 && whole.includes(t[point])) return null;
  const n = sign * Number(`${whole.replace(/[.,]/g, '') || '0'}.${part || '0'}`);
  return Number.isFinite(n) && Math.abs(n) <= 1e9 ? n : null;
}
/** Something is typed and it isn't an amount. */
export const isBad = (typed: string) => typed.trim() !== '' && parseAmount(typed) == null;

const round = (n: number) => Math.round(Number(n.toPrecision(15))) || 0; // never -0
const cents = (typed: string) => round((parseAmount(typed) ?? 0) * 100);
export function money(c: number): string {
  const n = Math.abs(c) / 100;
  return `${c < 0 ? '-' : ''}$${n.toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/** Shares `total` cents in proportion to `parts`, to the cent: the shares always add up to the total. */
export function share(total: number, parts: number[]): number[] {
  const sum = parts.reduce((s, p) => s + p, 0);
  const fair = parts.map((p) => (sum > 0 ? (total * p) / sum : total / parts.length));
  const out = fair.map(Math.floor);
  let left = total - out.reduce((s, n) => s + n, 0);
  // the spare cents go to whoever lost the most to rounding
  const order = fair.map((f, i) => ({ i, lost: f - out[i] })).sort((a, b) => b.lost - a.lost || a.i - b.i);
  for (let k = 0; left > 0 && order.length; k++, left--) out[order[k % order.length].i]++;
  return out;
}

// ---- Totals ------------------------------------------------------------------------------------------------------

/** The box of totals: a headline, how full the bar is (0 to 1), pairs, and a closing line. */
export type Totals = { label: string; value: string; over: boolean; bar: number | null; pairs: [string, string][]; hint: string };

/** Lines with something typed in them (a tick alone doesn't count). */
const filled = (f: NoteForm, rows: Row[]) => rows.filter((r) => r.some((v, i) => !TEMPLATES[f.k].cols[i].check && v.trim()));
const sum = (rows: Row[], col: number) => rows.reduce((s, r) => s + cents(r[col]), 0);
const part = (a: number, b: number) => (b > 0 ? Math.min(1, Math.max(0, a / b)) : 0);

export function totals(f: NoteForm): Totals | null {
  const rows = filled(f, f.g[0] ?? []);
  const top = cents(f.a[0] ?? '');
  const none = { over: false, bar: null, pairs: [], hint: '' };
  if (f.k === 'trip') {
    const planned = sum(rows, 1);
    const spent = sum(rows, 2);
    const days = parseAmount(f.a[1] ?? '') ?? 0;
    const pairs: [string, string][] = [['Planned', money(planned)], ['Spent', money(spent)]];
    const hint = days >= 1 && planned ? `Planned per day: ${money(round(planned / days))}` : '';
    if (top <= 0) return { ...none, label: 'Spent so far', value: money(spent), pairs, hint };
    const left = top - spent;
    return { label: left < 0 ? 'Over budget by' : 'Left to spend', value: money(Math.abs(left)), over: left < 0, bar: part(spent, top), pairs, hint };
  }
  if (f.k === 'basic') {
    const spent = sum(rows, 2);
    const over = top > 0 && spent > top;
    return {
      ...none, label: 'Total spent', value: money(spent), over, bar: top > 0 ? part(spent, top) : null,
      hint: top <= 0 ? '' : over ? `${money(spent - top)} over your ${money(top)} limit` : `${money(top - spent)} left of ${money(top)}`,
    };
  }
  if (f.k === 'home') {
    const all = sum(rows, 3);
    const paid = sum(rows.filter((r) => r[0]), 3);
    return {
      label: 'Still to pay', value: money(all - paid), over: top > 0 && all > top, bar: part(paid, all), pairs: [['Paid', money(paid)], ['All bills', money(all)]],
      hint: top <= 0 ? '' : all > top ? `${money(all - top)} short this month` : `${money(top - all)} left after bills`,
    };
  }
  if (f.k === 'split') {
    const items = sum(rows, 1);
    const tip = round((items * (parseAmount(f.a[1] ?? '') ?? 0)) / 100);
    const extra = top + tip;
    const mine = rows.map((r) => cents(r[1]));
    const each = share(items + extra, mine);
    return {
      ...none, label: 'Each person pays', value: rows.length ? '' : money(items + extra),
      pairs: [...rows.map((r, i): [string, string] => [r[0].trim() || 'Someone', money(each[i])]), ...(rows.length ? [['Whole bill', money(items + extra)] as [string, string]] : [])],
      hint: extra ? `Tax and tip are shared by what each person had.${tip ? ` Tip: ${money(tip)}` : ''}` : '',
    };
  }
  return null;
}

// ---- As text -----------------------------------------------------------------------------------------------------

function lineText(f: NoteForm, r: Row): string {
  const v = r.map((x) => x.trim());
  const amount = (x: string) => (!x ? '' : isBad(x) ? x : money(cents(x)));
  const join = (name: string, rest: string) => `- ${[name, rest].filter(Boolean).join(': ')}`;
  switch (f.k) {
    case 'trip': return join(v[0] || 'Other', [v[1] && `planned ${amount(v[1])}`, v[2] && `spent ${amount(v[2])}`].filter(Boolean).join(', '));
    case 'basic': return join([v[0], v[1]].filter(Boolean).join(', ') || 'Other', amount(v[2]));
    case 'home': return `- [${v[0] ? 'x' : ' '}] ${[[v[1] || 'Bill', v[2] && `due ${v[2]}`].filter(Boolean).join(', '), amount(v[3])].filter(Boolean).join(': ')}`;
    case 'split': return join(v[0] || 'Someone', v[1] && `had ${amount(v[1])}`);
    case 'itinerary': return `${join(v[0], v[1])}${!v[2] ? '' : v[0] || v[1] ? ` (${v[2]})` : v[2]}`;
  }
}

/** The whole note as readable text: totals first, so they show in the list. */
export function formText(f: NoteForm): string {
  const t = TEMPLATES[f.k];
  const blocks: string[][] = [];
  const any = f.g.some((rows) => filled(f, rows).length);
  const sums = totals(f);
  if (sums && any) blocks.push([sums.value ? `${sums.label}: ${sums.value}` : sums.label, ...sums.pairs.map(([a, b]) => `${a}: ${b}`), sums.hint].filter(Boolean));
  blocks.push(t.about.map((b, i) => (f.a[i].trim() ? `${b.label.replace(' (optional)', '')}: ${f.a[i].trim()}` : '')).filter(Boolean));
  f.g.forEach((rows, d) => {
    const lines = filled(f, rows).map((r) => lineText(f, r));
    if (lines.length) blocks.push(f.k === 'itinerary' ? [`Day ${d + 1}`, ...lines] : lines);
  });
  blocks.push(f.notes.trim() ? [f.notes.trim()] : []);
  return blocks.filter((b) => b.length).map((b) => b.join('\n')).join('\n\n');
}

// ---- Making and changing -----------------------------------------------------------------------------------------

/** What a note saves for a form: the boxes, and the text that goes with them. */
export function withText(f: NoteForm): { form: NoteForm; body: string } {
  const body = formText(f);
  return { form: { ...f, h: fingerprint(body) }, body };
}
export const newForm = (k: Kind) => withText({ v: 1, h: '', k, a: TEMPLATES[k].about.map(() => ''), g: [TEMPLATES[k].start.map((r) => [...r])], notes: '' });

export const lineCount = (f: NoteForm) => f.g.reduce((n, rows) => n + rows.length, 0);
const blank = (k: Kind): Row => TEMPLATES[k].cols.map(() => '');

export const setAbout = (f: NoteForm, i: number, v: string): NoteForm => ({ ...f, a: f.a.map((x, n) => (n === i ? clean(v) : x)) });
export const setCell = (f: NoteForm, g: number, r: number, c: number, v: string): NoteForm =>
  ({ ...f, g: f.g.map((rows, n) => (n === g ? rows.map((row, m) => (m === r ? row.map((x, k) => (k === c ? clean(v) : x)) : row)) : rows)) });
export const setNotes = (f: NoteForm, v: string): NoteForm => ({ ...f, notes: cleanNotes(v) });
/** Adds a line; the form comes back unchanged when it's full. */
export const addLine = (f: NoteForm, g: number): NoteForm =>
  (lineCount(f) >= MAX_LINES ? f : { ...f, g: f.g.map((rows, n) => (n === g ? [...rows, blank(f.k)] : rows)) });
export const addDay = (f: NoteForm): NoteForm => (f.k !== 'itinerary' || lineCount(f) >= MAX_LINES ? f : { ...f, g: [...f.g, [blank(f.k)]] });
export const removeLine = (f: NoteForm, g: number, r: number): NoteForm => ({ ...f, g: f.g.map((rows, n) => (n === g ? rows.filter((_, m) => m !== r) : rows)) });
export const removeDay = (f: NoteForm, g: number): NoteForm => (f.g.length > 1 ? { ...f, g: f.g.filter((_, n) => n !== g) } : f);

// ---- Reading saved ones ------------------------------------------------------------------------------------------

// the database refuses half an emoji (cut by a limit) and control characters
const whole = (s: string) => s.replace(/[\ud800-\udbff](?![\udc00-\udfff])/g, '').replace(/(^|[^\ud800-\udbff])[\udc00-\udfff]/g, '$1');
const clean = (s: string) => whole(s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').slice(0, MAX_FIELD));
const cleanNotes = (s: string) => whole(s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').slice(0, MAX_NOTES));

const rec = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown) => (typeof v === 'string' ? clean(v) : '');

/** A saved form, checked: the right boxes for its kind, within the limits. Null when there's none or it isn't for this text. */
export function readForm(raw: unknown, body: string): NoteForm | null {
  const r = rec(raw);
  const k = KINDS.find((x) => x === r?.k);
  if (!r || !k || r.v !== 1 || r.h !== fingerprint(body)) return null;
  const { about, cols } = TEMPLATES[k];
  let room = MAX_LINES;
  const groups = (k === 'itinerary' ? list(r.g).slice(0, MAX_LINES) : [list(r.g)[0]]).map((rows) => {
    const got = list(rows).slice(0, room).map((row) => cols.map((c, i) => (c.check ? (list(row)[i] ? 'x' : '') : text(list(row)[i]))));
    room -= got.length;
    return got;
  });
  const a = list(r.a);
  return { v: 1, h: r.h as string, k, a: about.map((_, i) => text(a[i])), g: groups.length ? groups : [[]], notes: typeof r.notes === 'string' ? cleanNotes(r.notes) : '' };
}

/** Puts a removed line back where it was (or as near as it can). */
export const insertLine = (f: NoteForm, g: number, r: number, row: Row): NoteForm => {
  if (lineCount(f) >= MAX_LINES) return f;
  const at = Math.min(g, f.g.length - 1);
  return { ...f, g: f.g.map((rows, n) => (n === at ? [...rows.slice(0, r), row, ...rows.slice(r)] : rows)) };
};
export const insertDay = (f: NoteForm, g: number, rows: Row[]): NoteForm =>
  (lineCount(f) + rows.length > MAX_LINES ? f : { ...f, g: [...f.g.slice(0, g), rows, ...f.g.slice(g)] });

/** For exports: the headline total and the day headings, larger and in bold. */
export function formStyle(f: NoteForm, body: string): NoteFormat | null {
  const head = totals(f) && f.g.some((rows) => filled(f, rows).length);
  const lines = body.split('\n').flatMap((line, n): FormatLine[] => {
    const top = n === 0 && head;
    return line && (top || (f.k === 'itinerary' && /^Day \d+$/.test(line))) ? [{ n, s: [{ f: 0, t: line.length, b: 1, z: 'large' }] }] : [];
  });
  return lines.length ? { v: 1, h: fingerprint(body), lines } : null;
}
