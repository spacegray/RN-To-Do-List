/**
 * Smart quick add. Turns "Call mom tomorrow 5pm #family !" into
 * { title: 'Call mom', due: <tomorrow 17:00>, tag: 'family', priority: 'high' }.
 * Pure function with an injectable "now" so it can be tested.
 */

import { holdLinks } from './links.ts';

export type Priority = 'low' | 'normal' | 'high';
export type ParsedTask = { title: string; due: number | null; tag: string | null; priority: Priority };

// A date word must stand on its own: not inside "tomorrow's", an email (tom@tomorrow.com) or a link (/today/)
const B = String.raw`(?<![\p{L}\p{N}_'’@/.:#-])`;
const A = String.raw`(?![\p{L}\p{N}_'’@/])`;
const TIME = new RegExp(`${B}(?:at\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)${A}|${B}(?:at\\s+)?([01]?\\d|2[0-3]):([0-5]\\d)${A}`, 'iu');
const NOON = new RegExp(`${B}(?:12\\s+)?noon${A}`, 'iu'); // "noon", "12 noon"; not "afternoon"
const DAY = new RegExp(`${B}(today|tonight|tomorrow|tmrw)${A}`, 'iu');
// "Friday", "on fri", "next Monday". "sat" and "sun" are also ordinary words, so they need "on" or "next" in front.
const WEEKDAY = new RegExp(`(?:${B}(on|next|this)\\s+)?${B}(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)${A}\\.?`, 'iu');
const WEEKDAY_INDEX: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
// "Dec 31", "December 31st, 2027", "31 Dec", "12/31" (month first, as in the US)
const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MONTH_DAY = new RegExp(`${B}(${MONTHS})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?${A}`, 'iu');
const DAY_MONTH = new RegExp(`${B}(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS})\\.?(?:,?\\s+(\\d{4}))?${A}`, 'iu');
// "12/31", but not a fraction: "1/2 of the doc", "3/4 cup flour"
const FRACTION = String.raw`(?!\s+(?:of|off|an?|cups?|tsp|tbsp|teaspoons?|tablespoons?|lbs?|pounds?|oz|ounces?|inch|inches|miles?|hours?|dozen|price)\b)`;
const NUMERIC_DATE = new RegExp(`${B}(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?${A}${FRACTION}`, 'iu');
const MONTH_INDEX = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// needs a letter: "#12" is an issue or order number and belongs in the title
const TAG = /(?:^|\s)#(?=[\p{N}_-]*\p{L})([\p{L}\p{N}_-]+)/u;
// a date after one of these words is what the task is about, not when it's due: "Ask about Friday", "Notes from Monday"
const TOPIC = /(?:^|\s)(?:about|re|regarding|from|since|last|past)\s*$/i;
const isTopic = (text: string, m: RegExpMatchArray) => TOPIC.test(text.slice(0, m.index));
const PRIORITY = /(?:^|\s)(!{1,2})(?=\s|$)/;

/** A real calendar date (no Feb 30), this year or, once it has passed, next year; null when it isn't one. */
function calendarDate(month: number, day: number, year: number | null, now: Date): Date | null {
  const y = year ?? now.getFullYear();
  const d = new Date(y, month, day);
  if (d.getMonth() !== month || d.getDate() !== day) return null;
  if (year == null && d.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) d.setFullYear(y + 1);
  return d;
}

export function parseTask(input: string, now: Date = new Date()): ParsedTask {
  const { text: words, back } = holdLinks(input);
  let text = ` ${words.trim()} `;
  let priority: Priority = 'normal';
  let tag: string | null = null;
  let hours: number | null = null;
  let minutes = 0;
  let dayOffset: number | null = null;
  let onDate: Date | null = null;

  const p = text.match(PRIORITY);
  if (p) { priority = 'high'; text = text.replace(PRIORITY, ' '); }

  const t = text.match(TAG);
  if (t) { tag = t[1].toLowerCase(); text = text.replace(TAG, ' '); }

  const dm0 = text.match(DAY);
  const d = dm0 && !isTopic(text, dm0) ? dm0 : null;
  if (d) {
    const word = d[1].toLowerCase();
    dayOffset = word === 'tomorrow' || word === 'tmrw' ? 1 : 0;
    if (word === 'tonight') hours = 20;
    text = text.replace(DAY, ' ');
  }

  // a date: "Dec 31", "31 Dec", "12/31"
  if (dayOffset === null) {
    const real = (m: RegExpMatchArray | null) => (m && !isTopic(text, m) ? m : null);
    const md = real(text.match(MONTH_DAY));
    const dm = md ? null : real(text.match(DAY_MONTH));
    const nd = md || dm ? null : real(text.match(NUMERIC_DATE));
    const found = md
      ? { re: MONTH_DAY, month: MONTH_INDEX.indexOf(md[1].slice(0, 3).toLowerCase()), day: Number(md[2]), year: md[3] }
      : dm
        ? { re: DAY_MONTH, month: MONTH_INDEX.indexOf(dm[2].slice(0, 3).toLowerCase()), day: Number(dm[1]), year: dm[3] }
        : nd ? { re: NUMERIC_DATE, month: Number(nd[1]) - 1, day: Number(nd[2]), year: nd[3] } : null;
    if (found) {
      const year = found.year ? (found.year.length === 2 ? 2000 + Number(found.year) : Number(found.year)) : null;
      onDate = calendarDate(found.month, found.day, year, now);
      if (onDate) text = text.replace(found.re, ' ');
    }
  }

  // a weekday, when no day or date was given: the next one coming (today only if the time is still ahead)
  let sameWeekday = false;
  const w = dayOffset === null && !onDate ? text.match(WEEKDAY) : null;
  if (w && !isTopic(text, w) && !(/^(sat|sun)$/i.test(w[2]) && !w[1])) {
    const target = WEEKDAY_INDEX[w[2].slice(0, 3).toLowerCase()];
    const diff = (target - now.getDay() + 7) % 7;
    const next = w[1]?.toLowerCase() === 'next';
    dayOffset = diff === 0 && next ? 7 : diff;
    sameWeekday = diff === 0 && !next;
    text = text.replace(WEEKDAY, ' ');
  }

  let typedTime = false;
  const noon = text.match(NOON);
  if (noon && !isTopic(text, noon) && !TIME.test(text)) text = text.replace(NOON, '12pm');
  const m = text.match(TIME);
  if (m) {
    let h: number;
    let min: number;
    if (m[3]) {
      h = Number(m[1]) % 12;
      if (m[3].toLowerCase() === 'pm') h += 12;
      min = m[2] ? Number(m[2]) : 0;
    } else {
      h = Number(m[4]); min = Number(m[5]);
      // "pick up kids at 3:30" means the afternoon: 1:00–6:59 without am/pm (or a leading zero) is pm
      if (!m[4].startsWith('0') && h >= 1 && h <= 6) h += 12;
    }
    if (h <= 23 && min <= 59) {
      hours = h; minutes = min; typedTime = true;
      text = text.replace(TIME, ' ');
    }
  }

  let due: number | null = null;
  if (hours !== null || dayOffset !== null || onDate) {
    const date = onDate ? new Date(onDate) : new Date(now);
    date.setSeconds(0, 0);
    if (!onDate) date.setDate(date.getDate() + (dayOffset ?? 0));
    date.setHours(hours ?? 9, hours !== null ? minutes : 0);
    // "5pm" with no day, already past today → tomorrow
    if (dayOffset === null && !onDate && date.getTime() <= now.getTime()) date.setDate(date.getDate() + 1);
    // "Friday 9am" typed on a Friday after 9am → next Friday
    if (sameWeekday && date.getTime() <= now.getTime()) date.setDate(date.getDate() + 7);
    // "call mom today" (or "tonight") with no time, typed after that time: the next whole hour, not already overdue
    if (!typedTime && date.getTime() <= now.getTime() && date.toDateString() === now.toDateString()) {
      date.setTime(now.getTime());
      date.setMinutes(0, 0, 0);
      date.setHours(Math.min(date.getHours() + 1, 23));
      if (date.getTime() <= now.getTime()) date.setMinutes(59);
    }
    due = date.getTime();
  }

  // drop a word left hanging by the date or time taken out ("Book table for Friday" → "Book table"), but only then
  const title = text.replace(/\s+/g, ' ').trim().replace(due !== null ? /\s+(at|by|on|for|due)$/i : /$^/, '').trim();
  return { title: back(title) || input.trim(), due, tag, priority };
}

/** "Today 5:00 pm", "Tomorrow 9:00 am", "Fri 10:00 am", "Dec 3, 9:00 am" */
export function formatDue(ts: number, now: Date = new Date()): string {
  const d = new Date(ts);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(d) - startOf(now)) / 86400000);
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Tomorrow ${time}`;
  if (days === -1) return `Yesterday ${time}`;
  if (days > 1 && days < 7) return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${time}`;
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`;
}

// words that end in a period without ending a sentence ("Dr. Lee", "St. Louis", "e.g. milk")
const ABBREVIATIONS = new Set(['dr', 'mr', 'mrs', 'ms', 'st', 'jr', 'sr', 'vs', 'etc', 'e.g', 'i.e', 'a.m', 'p.m', 'no', 'approx', 'appt', 'ave', 'mt', 'ft']);

/** List names that hold items rather than to-dos, where "milk, eggs, bread" means things, not to-dos. */
export const isItemList = (name: string) => /grocer|shopping|\bshop\b|market|pantry|packing|\bpack\b|supplies|ingredients|to buy|wish ?list|gifts?\b/i.test(name);

/**
 * The separate things in a comma list: "milk, eggs, and bread" → 3. Commas never split on their own (what's typed stays
 * one task); this is what the "Break into 3 tasks" button makes. Empty when there's nothing to break up.
 */
export function commaPieces(input: string): string[] {
  const { text, back } = holdLinks(input);
  // not inside a number (2,000 or 1,5 kg) or a date (Dec 31, 2027)
  const cut = (s: string) => s.split(/\s*(?<!\d),(?!\d)(?!\s+\d{4}\b)\s*|\s*(?<!\d),\s+(?!\d{4}\b)|\s*(?<=\d),\s+(?!\d{4}\b)/)
    .map((p) => p.replace(/^(?:and|or|&)\s+/i, '').trim()).filter(Boolean);
  const whole = splitTasks(text);
  const parts = whole.flatMap(cut);
  return parts.length > whole.length ? parts.map(back) : [];
}

/**
 * Splits typed or pasted text into separate tasks: one per line, per ";", and per sentence ("Buy stamps. Call the
 * bank tomorrow. Water plants"). Commas stay (see commaPieces). List bullets ("- ", "• ", "1. ") are dropped.
 * Short words like "Dr." don't end a sentence.
 */
export function splitTasks(input: string): string[] {
  const { text: words, back } = holdLinks(input);
  const out: string[] = [];
  for (const line of words.split(/\r?\n|;/)) {
    const text = line.replace(/^\s*(?:[-*•–]|\d{1,2}[.)])\s+/, '').trim();
    if (!text) continue;
    let start = 0;
    const end = /([.!?]+)\s+(?=\S)/g;
    let m: RegExpExecArray | null;
    while ((m = end.exec(text))) {
      const before = text.slice(start, m.index).split(/\s+/).pop() ?? '';
      const word = before.toLowerCase().replace(/\.$/, '');
      if (m[1] === '.' && (ABBREVIATIONS.has(word) || /^[a-z]$/i.test(word))) continue;
      // a "!" or "!!" standing on its own is the high-priority marker, not the end of a sentence
      if (/^!{1,2}$/.test(m[1]) && (m.index === 0 || /\s/.test(text[m.index - 1]))) continue;
      out.push(text.slice(start, m.index));
      start = m.index + m[0].length;
    }
    out.push(text.slice(start));
  }
  return out
    .map((s) => s.trim().replace(/[.]+$/, '').trim())
    .filter(Boolean)
    .map(back);
}
