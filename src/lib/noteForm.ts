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

import { CURRENCIES, formatMoney, signOf } from './currency.ts';
import { payLink, payWay } from './payWays.ts';
import { US_AVERAGE } from './salesTax.ts';
import type { FolderId } from './folders.ts';
import { fingerprint, type FormatLine, type NoteFormat } from './noteFormat.ts';
import { linksIn } from './links.ts';
import { isPicture, readStays, stayLines, type Stay } from './stays.ts';
import { clean, going, personName, readWho, whoLines, whole, type Who } from './travelers.ts';

export const KINDS = ['trip', 'basic', 'home', 'split', 'itinerary'] as const;
export type Kind = (typeof KINDS)[number];
/** A line of boxes. A tick box holds 'x' or nothing. */
export type Row = string[];
/** `a`: the boxes at the top. `g`: groups of lines, one per day for an itinerary and just one otherwise. */
export type NoteForm = { v: 1; h: string; k: Kind; a: string[]; g: Row[][]; notes: string; /** an itinerary's travelers */ who?: Who; /** its places to stay */ stay?: Stay[]; /** the host's note to the group */ say?: string; /** what the pages behind its links are called */ seen?: Seen[]; /** the trip total isn't shown */ nosum?: true; /** dollars for one unit of each other currency used, and the day of that rate */ fx?: Record<string, [number, string]> };
/** A link's page: its name and picture, and its address `a` and price (`c` amount, `u` currency, `w` who it's for) when it gave them. */
export type Seen = { l: string; n: string; i: string; a?: string; c?: string; u?: string; w?: string };

type Box = { label: string; money?: boolean; hint?: string; /** filled in to begin with */ first?: string; /** kept with the note, but not a box of its own */ hidden?: boolean; /** the most characters it takes */ max?: number };
export type Column = Box & { check?: boolean };
type Template = {
  name: string; say: string; /** where a new one goes */ folder: FolderId; title: (now: Date) => string;
  about: Box[]; cols: Column[]; start: Row[]; /** what "+ Add" adds */ line: string;
};

const month = (d: Date) => d.toLocaleDateString('en-US', { month: 'long' });
export const TEMPLATES: Record<Kind, Template> = {
  trip: {
    name: 'Trip budget', say: 'Planned and spent, side by side', folder: 'travel', title: () => 'Trip budget',
    about: [{ label: 'Budget', money: true }, { label: 'Days', money: true }],
    cols: [{ label: 'What' }, { label: 'Planned', money: true }, { label: 'Spent', money: true }],
    start: [['Flights', '', ''], ['Place to stay', '', ''], ['Food', '', ''], ['Getting around', '', ''], ['Things to do', '', '']], line: 'a line',
  },
  basic: {
    name: 'Basic expenses', say: 'What, when and how much', folder: 'finance', title: (d) => `${month(d)} expenses`,
    about: [{ label: 'Spending limit (optional)', money: true }],
    cols: [{ label: 'Date' }, { label: 'What' }, { label: 'Amount', money: true }],
    start: [['', '', ''], ['', '', ''], ['', '', '']], line: 'a line',
  },
  home: {
    name: 'Home expenses', say: 'Income, bills to tick off and savings', folder: 'finance', title: (d) => `Home: ${month(d)}`,
    about: [{ label: 'Income', money: true }, { label: 'Savings', money: true }],
    cols: [{ label: 'Paid', check: true }, { label: 'Bill' }, { label: 'Due' }, { label: 'Amount', money: true }],
    start: ['Rent', 'Electricity', 'Water', 'Internet', 'Groceries'].map((b) => ['', b, '', '']), line: 'a bill',
  },
  split: {
    name: 'Split a bill', say: 'Who pays what, with tax and tip', folder: 'finance', title: () => 'Split bill',
    // in the order of SPLIT
    about: [
      { label: 'Total ($)', money: true }, { label: 'Sales tax (%)', money: true, first: String(US_AVERAGE) }, { label: 'Tip (%)', money: true },
      { label: 'Split', hidden: true }, { label: 'Tax place', hidden: true, first: 'US average' }, { label: 'Pay with', hidden: true }, { label: 'Pay to', hidden: true },
    ],
    cols: [{ label: 'Name' }, { label: 'Their items', money: true }, { label: 'Email', hidden: true, max: 120 }],
    start: [['Me', '', ''], ['', '', '']], line: 'a person',
  },
  itinerary: {
    name: 'Trip itinerary', say: 'Each day, hour by hour', folder: 'travel', title: () => 'Trip itinerary',
    about: [{ label: 'Where' }, { label: 'Dates' }],
    // in the order of PLAN
    cols: [{ label: 'Time', max: 60 }, { label: 'Plan' }, { label: 'Note', hint: 'Address or details' }, { label: 'Cost', money: true, hidden: true, max: 20 }, { label: 'Link', hidden: true, max: 380 }, { label: 'Left out of the total', check: true, hidden: true }, { label: 'Currency', hidden: true, max: 3 }],
    start: [['', '', '', '', '', '', '']], line: 'a plan',
  },
};

/** Where a split bill keeps things in `a`. */
export const SPLIT = { total: 0, tax: 1, tip: 2, how: 3, place: 4, pay: 5, to: 6 } as const;
/** Where a person's email is in a split bill's line. */
export const EMAIL = 2;
/** Where a plan keeps things in its line. */
export const PLAN = { time: 0, plan: 1, note: 2, cost: 3, link: 4, out: 5, cur: 6 } as const;
/** The tax place when the total has tax in it already. */
export const INCLUDED = 'included';

export const MAX_LINES = 100; // with the limits below, the text always fits in a synced note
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

/** An amount in any currency: $1,250, €59, AUD 80. */
export function moneyIn(c: number, code: string): string {
  if (code === 'USD') return money(c);
  const n = formatMoney(Math.abs(c) / 100, code).replace(/\.00$/, '');
  const sign = signOf(code);
  return `${c < 0 ? '-' : ''}${sign || `${code} `}${n}`;
}
/** A plan's currency; dollars unless another was picked. */
export const curOf = (r: Row): string => { const v = (r[PLAN.cur] ?? '').toUpperCase(); return v in CURRENCIES ? v : 'USD'; };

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
export type Totals = { label: string; value: string; over: boolean; bar: number | null; pairs: [string, string][]; hint: string; /** a line goes above this pair */ line?: number };

/** Lines with something typed in them (a tick alone doesn't count). */
const filled = (f: NoteForm, rows: Row[]) => rows.filter((r) => r.some((v, i) => { const c = TEMPLATES[f.k].cols[i]; return !c.check && !(f.k === 'split' && c.hidden) && v.trim(); }));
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
    // savings aren't a bill: they never count as something to pay, only in what's left of the income
    const saving = Math.max(0, cents(f.a[1] ?? ''));
    const left = top - all - saving;
    return {
      label: 'Still to pay', value: money(all - paid), over: top > 0 && left < 0, bar: part(paid, all),
      pairs: [['Paid', money(paid)], ['All bills', money(all)], ...(saving ? [['Savings', money(saving)] as [string, string]] : [])],
      hint: top <= 0 ? '' : left < 0 ? `${money(-left)} short this month` : `${money(left)} left after bills${saving ? ' and savings' : ''}`,
    };
  }
  if (f.k === 'split') return splitTotals(f);
  return null;
}

// ---- Splitting a bill --------------------------------------------------------------------------------------------

export const SPLITS = [['50', '50/50'], ['60', '60/40'], ['70', '70/30'], ['tip', 'Just tip']] as const;
type How = (typeof SPLITS)[number][0];
/** The chosen split, and whether it's turned around. Null when the amounts were typed. */
export function splitHow(f: NoteForm): { how: How; flipped: boolean } | null {
  const v = f.a[SPLIT.how] ?? '';
  const how = SPLITS.find(([id]) => id === v.replace(/^r/, ''))?.[0];
  return f.k === 'split' && how ? { how, flipped: v[0] === 'r' } : null;
}
const put = (f: NoteForm, i: number, v: string): NoteForm => ({ ...f, a: f.a.map((x, n) => (n === i ? clean(v) : x)) });
const typed = (c: number) => (c % 100 ? (c / 100).toFixed(2) : String(c / 100));

/** Everyone's part of the bill for a split. With more than two people, the rest share the second part evenly. */
function weights(how: How, flipped: boolean, n: number): number[] {
  const first = { 50: 0, 60: 60, 70: 70, tip: 100 }[how];
  const w = Array.from({ length: n }, (_, i) => (how === '50' || n === 1 ? 1 : i ? (100 - first) / (n - 1) : first));
  return flipped ? w.reverse() : w;
}
/** Fills in "Their items" again when the total or the people change. */
function refill(f: NoteForm): NoteForm {
  const s = splitHow(f);
  const rows = f.g[0];
  if (!s || !rows?.length) return f;
  const total = Math.max(0, cents(f.a[SPLIT.total]));
  const each = share(total, weights(s.how, s.flipped, rows.length));
  return { ...f, g: [rows.map((r, i) => [r[0], total ? typed(each[i]) : '', ...r.slice(EMAIL)])] };
}
/** Splits the total one of the common ways. Without a total, what's typed for each person is added up first. */
export function splitBy(f: NoteForm, how: How): NoteForm {
  const items = sum(f.g[0] ?? [], 1);
  const g = f.g[0]?.length ? f.g : [[blank(f.k), blank(f.k)]];
  return refill(put(cents(f.a[SPLIT.total]) <= 0 && items > 0 ? put({ ...f, g }, SPLIT.total, typed(items)) : { ...f, g }, SPLIT.how, how));
}
/** Turns the amounts around: the first person gets the last one's, and so on. */
export function flipSplit(f: NoteForm): NoteForm {
  const s = splitHow(f);
  if (s) return refill(put(f, SPLIT.how, s.flipped ? s.how : `r${s.how}`));
  const amounts = f.g[0].map((r) => r[1]).reverse();
  return { ...f, g: [f.g[0].map((r, i) => [r[0], amounts[i], ...r.slice(EMAIL)])] };
}
export const setTax = (f: NoteForm, rate: string, place: string): NoteForm => put(put(f, SPLIT.tax, rate), SPLIT.place, place);
/** A username for one app isn't one for another, so it only stays when the next way to pay asks for the same thing. */
export const setPay = (f: NoteForm, way: string): NoteForm => {
  const same = payWay(f.a[SPLIT.pay])?.field === payWay(way)?.field;
  return put(same ? f : put(f, SPLIT.to, ''), SPLIT.pay, way);
};

function splitTotals(f: NoteForm): Totals {
  const rows = filled(f, f.g[0] ?? []);
  const mine = rows.map((r) => cents(r[1]));
  const items = mine.reduce((s, n) => s + n, 0);
  const total = cents(f.a[SPLIT.total]);
  const base = total > 0 ? total : items;
  const rate = (i: number) => Math.max(0, parseAmount(f.a[i] ?? '') ?? 0);
  const tax = round((base * rate(SPLIT.tax)) / 100);
  const tip = round((base * rate(SPLIT.tip)) / 100);
  const all = base + tax + tip;
  const left = base - items;
  const s = splitHow(f);
  let each: number[];
  if (s?.how === 'tip' && rows.length > 1) {
    // one person has the bill, everyone else has the tip
    const payer = s.flipped ? rows.length - 1 : 0;
    const tips = share(tip, rows.map((_, i) => (i === payer ? 0 : 1)));
    each = mine.map((n, i) => (i === payer ? n + tax : n + tips[i]));
  } else each = share(items + tax + tip, mine);
  // what nobody has yet keeps its own tax and tip
  if (s?.how !== 'tip' && left > 0 && items > 0) each = share(all, [...mine, left]).slice(0, rows.length);
  const extras: [string, string][] = [
    ...(total > 0 || items ? [['Total', money(base)] as [string, string]] : []),
    ...(tax ? [[`Sales tax (${rate(SPLIT.tax)}%)`, money(tax)] as [string, string]] : []),
    ...(tip ? [[`Tip (${rate(SPLIT.tip)}%)`, money(tip)] as [string, string]] : []),
  ];
  const none = { over: false, bar: null };
  if (!items) return { ...none, label: 'Whole bill', value: money(all), pairs: extras, hint: base ? 'Tap a split, or type what each person had.' : 'Type the total to begin.' };
  return {
    ...none, label: 'Each person pays', value: '', over: left < 0, line: rows.length,
    pairs: [...rows.map((r, i): [string, string] => [r[0].trim() || (s ? `Person ${i + 1}` : 'Someone'), money(each[i])]), ...extras, ['Whole bill', money(all)]],
    hint: left > 0 ? `${money(left)} of the total isn't anyone's yet.` : left < 0 ? `Their items come to ${money(-left)} more than the total.` : '',
  };
}

/** Everyone on a bill with what they pay, and under it what makes up the whole. Empty until there are amounts. */
export function billShares(f: NoteForm): { name: string; email: string; pays: string; sums: [string, string][] }[] {
  if (f.k !== 'split') return [];
  const t = splitTotals(f);
  if (t.line == null) return [];
  return filled(f, f.g[0] ?? []).map((r, i) => ({ name: t.pairs[i][0], email: r[EMAIL].trim(), pays: t.pairs[i][1], sums: t.pairs.slice(t.line) }));
}

// ---- What a trip costs ---------------------------------------------------------------------------------------------

export type Cost = { /** its day and line, as a key */ id: string; name: string; /** in dollars; 0 until there's a rate */ cents: number; /** counted in the total */ on: boolean; /** as it was typed, "€59" */ typed: string; /** it's in another currency and there's no rate for it yet */ lost: boolean };
/** The plans with a cost, in order. */
export const costsOf = (f: NoteForm): Cost[] => (f.k !== 'itinerary' ? [] : f.g.flatMap((rows, g) => rows.flatMap((r, i) => {
  const c = cents(r[PLAN.cost] ?? '');
  const cur = curOf(r);
  const rate = cur === 'USD' ? 1 : f.fx?.[cur]?.[0] ?? 0;
  return c > 0 ? [{ id: `${g}.${i}`, name: r[PLAN.plan].trim() || r[PLAN.note].trim() || `Day ${g + 1}`, cents: round(c * rate), on: !r[PLAN.out], typed: moneyIn(c, cur), lost: !rate }] : [];
})));
export const costSum = (f: NoteForm) => costsOf(f).reduce((s, c) => s + (c.on ? c.cents : 0), 0);
/** The trip's total as shown, or empty when it's turned off or nothing is in it. */
export const tripTotal = (f: NoteForm) => {
  const on = f.nosum ? [] : costsOf(f).filter((c) => c.on);
  const lost = on.filter((c) => c.lost).map((c) => c.typed);
  // what can't be converted yet is named, never left out quietly
  return on.length ? [...(lost.length < on.length ? [money(costSum(f))] : []), ...lost].join(' + ') : '';
};
/** Keeps a rate with the trip, and drops the ones no cost uses. */
export const setRate = (f: NoteForm, code: string, rate: number, date: string): NoteForm => {
  const used = new Set(f.g.flatMap((rows) => rows.map(curOf)));
  const fx = Object.fromEntries(Object.entries({ ...f.fx, [code]: [Number(rate.toPrecision(7)), date] as [number, string] }).filter(([k]) => used.has(k) && k !== 'USD'));
  return { ...f, fx };
};
const readRates = (raw: unknown): NoteForm['fx'] => {
  const out = Object.entries(rec(raw) ?? {}).flatMap(([k, v]): [string, [number, string]][] => {
    const [rate, date] = list(v);
    return k in CURRENCIES && k !== 'USD' && typeof rate === 'number' && rate > 0 && rate < 1e6 && typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? [[k, [rate, date]]] : [];
  });
  return out.length ? Object.fromEntries(out) : undefined;
};

/** The people a bill from this trip would start with. */
export const payers = (f: NoteForm): { name: string; email: string }[] => (f.who ? going(f.who).map((p, i) => ({ name: personName(p, i), email: p.e })) : [{ name: 'Me', email: '' }]);

/** A split bill made from a trip: the people, the total shared evenly, and what it was for in the notes. */
export function billFrom(trip: string, people: { name: string; email: string }[], costs: { name: string; cents: number }[]): NoteForm {
  const f = newForm('split').form;
  const rows: Row[] = people.map((p) => [clean(p.name), '', clean(p.email, 120)]);
  while (rows.length < 2) rows.push(blank('split'));
  const total = costs.reduce((s, c) => s + c.cents, 0);
  // what a plan cost usually has its tax in it
  const start = setTax({ ...f, g: [rows.slice(0, MAX_LINES)] }, '0', INCLUDED);
  const notes = costs.length ? [`From ${trip.trim() || 'your trip'}:`, ...costs.map((c) => `- ${c.name}: ${money(c.cents)}`)].join('\n') : '';
  return setNotes(total > 0 ? splitBy(setAbout(start, SPLIT.total, typed(total)), '50') : start, notes);
}

// ---- As text -----------------------------------------------------------------------------------------------------

/** "$80", or "€59 (about $69.30)". */
function costText(f: NoteForm, r: Row): string {
  const typed = r[PLAN.cost].trim();
  const cur = curOf(r);
  if (isBad(typed)) return typed;
  const rate = f.fx?.[cur]?.[0];
  return `${moneyIn(cents(typed), cur)}${cur !== 'USD' && rate ? ` (about ${money(round(cents(typed) * rate))})` : ''}`;
}
function lineText(f: NoteForm, r: Row): string {
  const v = r.map((x) => x.trim());
  const amount = (x: string) => (!x ? '' : isBad(x) ? x : money(cents(x)));
  const join = (name: string, rest: string) => `- ${[name, rest].filter(Boolean).join(': ')}`;
  switch (f.k) {
    case 'trip': return join(v[0] || 'Other', [v[1] && `planned ${amount(v[1])}`, v[2] && `spent ${amount(v[2])}`].filter(Boolean).join(', '));
    case 'basic': return join([v[0], v[1]].filter(Boolean).join(', ') || 'Other', amount(v[2]));
    case 'home': return `- [${v[0] ? 'x' : ' '}] ${[[v[1] || 'Bill', v[2] && `due ${v[2]}`].filter(Boolean).join(', '), amount(v[3])].filter(Boolean).join(': ')}`;
    case 'split': return join(v[0] || 'Someone', v[1] && `had ${amount(v[1])}`);
    case 'itinerary': {
      const what = `${join(v[0], v[1])}${!v[2] ? '' : v[0] || v[1] ? ` (${v[2]})` : v[2]}`;
      // the link goes last, with nothing after it that could be taken for a part of it
      return `${what}${v[3] ? `${what === '- ' ? '' : ', '}${costText(f, r)}` : ''}${v[4] ? `${what === '- ' && !v[3] ? '' : ' '}${v[4]}` : ''}`;
    }
  }
}

/** Something to add up. A split bill counts from its total on. */
const hasData = (f: NoteForm) => f.g.some((rows) => filled(f, rows).some((r) => f.k !== 'split' || r[1].trim())) || (f.k === 'split' && cents(f.a[SPLIT.total]) > 0);

/** The whole note as readable text: totals first, so they show in the list. */
export function formText(f: NoteForm): string {
  const t = TEMPLATES[f.k];
  const blocks: string[][] = [];
  const any = hasData(f);
  const sums = totals(f);
  if (sums && any) blocks.push([sums.value ? `${sums.label}: ${sums.value}` : sums.label, ...sums.pairs.map(([a, b]) => `${a}: ${b}`), sums.hint].filter(Boolean));
  const pay = f.k === 'split' ? payWay(f.a[SPLIT.pay]) : null;
  if (pay) {
    const to = f.a[SPLIT.to].trim();
    blocks.push([`Pay with ${pay.name}${to ? `: ${to}` : ''}`, payLink(pay.id, to)?.replace(/^sms:.*/, '') ?? ''].filter(Boolean));
  }
  // a split bill's are with the totals already
  if (f.k !== 'split') blocks.push(t.about.map((b, i) => (f.a[i].trim() ? `${b.label.replace(' (optional)', '')}: ${f.a[i].trim()}` : '')).filter(Boolean));
  if (f.k === 'itinerary') blocks.push(f.say?.trim() ? [f.say.trim()] : [], whoLines(f.who), stayLines(f.stay));
  f.g.forEach((rows, d) => {
    const lines = filled(f, rows).map((r) => lineText(f, r));
    if (lines.length) blocks.push(f.k === 'itinerary' ? [`Day ${d + 1}`, ...lines] : lines);
  });
  if (tripTotal(f)) blocks.push([`Trip total: ${tripTotal(f)}`]);
  blocks.push(f.notes.trim() ? [f.notes.trim()] : []);
  return blocks.filter((b) => b.length).map((b) => b.join('\n')).join('\n\n');
}

// ---- Making and changing -----------------------------------------------------------------------------------------

/** What a note saves for a form: the boxes, and the text that goes with them. */
export function withText(f: NoteForm): { form: NoteForm; body: string } {
  const body = formText(f);
  return { form: { ...f, h: fingerprint(body) }, body };
}
export const newForm = (k: Kind) => withText({ v: 1, h: '', k, a: TEMPLATES[k].about.map((b) => b.first ?? ''), g: [TEMPLATES[k].start.map((r) => [...r])], notes: '' });

export const lineCount = (f: NoteForm) => f.g.reduce((n, rows) => n + rows.length, 0);
const blank = (k: Kind): Row => TEMPLATES[k].cols.map(() => '');

export const setAbout = (f: NoteForm, i: number, v: string): NoteForm => {
  if (f.k !== 'split') return put(f, i, v);
  return i === SPLIT.tax ? setTax(f, v, '') : i === SPLIT.total ? refill(put(f, i, v)) : put(f, i, v);
};
export const setCell = (f: NoteForm, g: number, r: number, c: number, v: string): NoteForm =>
  ({ ...(f.k === 'split' && c === 1 ? put(f, SPLIT.how, '') : f), g: f.g.map((rows, n) => (n === g ? rows.map((row, m) => (m === r ? row.map((x, k) => (k === c ? clean(v, TEMPLATES[f.k].cols[c].max) : x)) : row)) : rows)) });
export const setWho = (f: NoteForm, who: Who): NoteForm => ({ ...f, who });
export const setStays = (f: NoteForm, stay: Stay[]): NoteForm => ({ ...f, stay });
export const setNoSum = (f: NoteForm, off: boolean): NoteForm => { const { nosum: _, ...rest } = f; return off ? { ...rest, nosum: true } : rest; };
const MAX_SEEN = 60;
export const seenOf = (f: NoteForm, link: string) => f.seen?.find((x) => x.l === link);
/** Keeps what a link's page said, and forgets pages no plan links to any more. */
export const setSeen = (f: NoteForm, s: Seen): NoteForm => {
  const used = new Set(f.g.flatMap((rows) => rows.map((r) => linkOf(r[PLAN.link] ?? ''))));
  return { ...f, seen: [...(f.seen ?? []).filter((x) => x.l !== s.l), s].filter((x) => used.has(x.l)).slice(-MAX_SEEN) };
};
const readSeen = (raw: unknown): Seen[] => list(raw).slice(0, MAX_SEEN).flatMap((x) => {
  const r = rec(x);
  const l = linkOf(String(r?.l ?? ''));
  const n = clean(String(r?.n ?? ''), 120);
  const i = String(r?.i ?? '');
  const a = text(r?.a, 200);
  const c = text(r?.c, 20);
  const u = String(r?.u ?? '');
  return l && n ? [{ l, n, i: isPicture(i) ? i : '', ...(a ? { a } : null), ...(c && !isBad(c) && u in CURRENCIES ? { c, u, w: text(r?.w, 40) } : null) }] : [];
});
export const MAX_SAY = 600;
export const setSay = (f: NoteForm, v: string): NoteForm => ({ ...f, say: cleanNotes(v).slice(0, MAX_SAY) });
/** What a page said, kept with its link. An empty plan, address or cost is filled in; anything typed stays as it is. */
export const fillFromPage = (f: NoteForm, s: Seen): NoteForm => setSeen({ ...f, g: f.g.map((rows) => rows.map((r) => {
  if (linkOf(r[PLAN.link] ?? '') !== s.l) return r;
  const out = [...r];
  const fill = (i: number, v: string) => { if (!out[i]?.trim() && v) out[i] = clean(v, TEMPLATES.itinerary.cols[i].max); };
  if (!out[PLAN.cost].trim() && s.c) out[PLAN.cur] = s.u && s.u !== 'USD' ? s.u : '';
  fill(PLAN.plan, s.n); fill(PLAN.note, s.a ?? ''); fill(PLAN.cost, s.c ?? '');
  return out;
})) }, s);
/** The page's price isn't the one typed. */
export const otherPrice = (r: Row, s: Seen) => !!s.c && (parseAmount(r[PLAN.cost]) !== parseAmount(s.c) || curOf(r) !== s.u);
/** What a plan's link opens, once it is one. A bare "example.com/menu" counts too. */
export const linkOf = (typed: string): string | null => {
  const v = typed.trim();
  if (!v || /\s/.test(v)) return null;
  return linksIn(v)[0] ?? (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}([/?#]|$)/i.test(v) ? linksIn(`https://${v}`)[0] ?? null : null);
};
/** Longer than a link box holds: cut short, it would open the wrong page. */
export const linkTooLong = (v: string) => v.length > (TEMPLATES.itinerary.cols[PLAN.link].max ?? 0);
export const setNotes = (f: NoteForm, v: string): NoteForm => ({ ...f, notes: cleanNotes(v) });
/** Adds a line; the form comes back unchanged when it's full. */
export const addLine = (f: NoteForm, g: number): NoteForm =>
  (lineCount(f) >= MAX_LINES ? f : refill({ ...f, g: f.g.map((rows, n) => (n === g ? [...rows, blank(f.k)] : rows)) }));
export const addDay = (f: NoteForm): NoteForm => (f.k !== 'itinerary' || lineCount(f) >= MAX_LINES ? f : { ...f, g: [...f.g, [blank(f.k)]] });
export const removeLine = (f: NoteForm, g: number, r: number): NoteForm => refill({ ...f, g: f.g.map((rows, n) => (n === g ? rows.filter((_, m) => m !== r) : rows)) });
export const removeDay = (f: NoteForm, g: number): NoteForm => (f.g.length > 1 ? { ...f, g: f.g.filter((_, n) => n !== g) } : f);

// ---- Reading saved ones ------------------------------------------------------------------------------------------

const cleanNotes = (s: string) => whole(s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').slice(0, MAX_NOTES));

const rec = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, max?: number) => (typeof v === 'string' ? clean(v, max) : '');

/** A saved form, checked: the right boxes for its kind, within the limits. Null when there's none or it isn't for this text. */
export function readForm(raw: unknown, body: string): NoteForm | null {
  const r = rec(raw);
  const k = KINDS.find((x) => x === r?.k);
  if (!r || !k || r.v !== 1 || r.h !== fingerprint(body)) return null;
  const { about, cols } = TEMPLATES[k];
  let room = MAX_LINES;
  const groups = (k === 'itinerary' ? list(r.g).slice(0, MAX_LINES) : [list(r.g)[0]]).map((rows) => {
    const got = list(rows).slice(0, room).map((row) => cols.map((c, i) => (c.check ? (list(row)[i] ? 'x' : '') : text(list(row)[i], c.max))));
    room -= got.length;
    return got;
  });
  const a = list(r.a);
  const who = k === 'itinerary' ? readWho(r.who) : null;
  const stay = k === 'itinerary' ? readStays(r.stay) : [];
  const say = k === 'itinerary' && typeof r.say === 'string' ? cleanNotes(r.say).slice(0, MAX_SAY) : '';
  const seen = k === 'itinerary' ? readSeen(r.seen) : [];
  const fx = k === 'itinerary' ? readRates(r.fx) : undefined;
  return { v: 1, h: r.h as string, k, a: about.map((_, i) => text(a[i])), g: groups.length ? groups : [[]], notes: typeof r.notes === 'string' ? cleanNotes(r.notes) : '', ...(who ? { who } : null), ...(stay.length ? { stay } : null), ...(say ? { say } : null), ...(seen.length ? { seen } : null), ...(k === 'itinerary' && r.nosum === true ? { nosum: true as const } : null), ...(fx ? { fx } : null) };
}

/** A note that is (still) a template sheet: these are what Docs shows. */
export const isSheet = (n: { form?: unknown; body: string }) => !!n.form && (isBlank(n.form) || readForm(n.form, n.body) != null);

/**
 * A blank sheet in Docs: an ordinary note to write in, kept with the docs by this mark. It has no boxes, so `readForm`
 * gives nothing for it and the editor shows plain paper, as do versions of the app from before it.
 */
export const BLANK = { v: 1, h: '', k: 'blank' } as unknown as NoteForm;
export const isBlank = (raw: unknown) => rec(raw)?.k === 'blank';
/** The boxes, or a blank sheet's mark. */
export const keepForm = (raw: unknown, body: string): NoteForm | null => (isBlank(raw) ? BLANK : readForm(raw, body));

/** Puts a removed line back where it was (or as near as it can). */
export const insertLine = (f: NoteForm, g: number, r: number, row: Row): NoteForm => {
  if (lineCount(f) >= MAX_LINES) return f;
  const at = Math.min(g, f.g.length - 1);
  return refill({ ...f, g: f.g.map((rows, n) => (n === at ? [...rows.slice(0, r), row, ...rows.slice(r)] : rows)) });
};
export const insertDay = (f: NoteForm, g: number, rows: Row[]): NoteForm =>
  (lineCount(f) + rows.length > MAX_LINES ? f : { ...f, g: [...f.g.slice(0, g), rows, ...f.g.slice(g)] });

/** For exports: the headline total and the day headings, larger and in bold. */
export function formStyle(f: NoteForm, body: string): NoteFormat | null {
  const head = totals(f) && hasData(f);
  const lines = body.split('\n').flatMap((line, n): FormatLine[] => {
    const top = n === 0 && head;
    return line && (top || (f.k === 'itinerary' && /^Day \d+$/.test(line))) ? [{ n, s: [{ f: 0, t: line.length, b: 1, z: 'large' }] }] : [];
  });
  return lines.length ? { v: 1, h: fingerprint(body), lines } : null;
}
