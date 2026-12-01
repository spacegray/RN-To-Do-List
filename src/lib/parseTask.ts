/**
 * Smart quick add. Turns "Call mom tomorrow 5pm #family !" into
 * { title: 'Call mom', due: <tomorrow 17:00>, tag: 'family', priority: 'high' }.
 * Pure function with an injectable "now" so it can be tested.
 */

export type Priority = 'low' | 'normal' | 'high';
export type ParsedTask = { title: string; due: number | null; tag: string | null; priority: Priority };

const TIME = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/i;
const DAY = /\b(today|tonight|tomorrow|tmrw)\b/i;
const TAG = /(?:^|\s)#([\p{L}\p{N}_-]+)/u;
const PRIORITY = /(?:^|\s)(!{1,2})(?=\s|$)/;

export function parseTask(input: string, now: Date = new Date()): ParsedTask {
  let text = ` ${input.trim()} `;
  let priority: Priority = 'normal';
  let tag: string | null = null;
  let hours: number | null = null;
  let minutes = 0;
  let dayOffset: number | null = null;

  const p = text.match(PRIORITY);
  if (p) { priority = 'high'; text = text.replace(PRIORITY, ' '); }

  const t = text.match(TAG);
  if (t) { tag = t[1].toLowerCase(); text = text.replace(TAG, ' '); }

  const d = text.match(DAY);
  if (d) {
    const word = d[1].toLowerCase();
    dayOffset = word === 'tomorrow' || word === 'tmrw' ? 1 : 0;
    if (word === 'tonight') hours = 20;
    text = text.replace(DAY, ' ');
  }

  const m = text.match(TIME);
  if (m) {
    if (m[3]) {
      let h = Number(m[1]) % 12;
      if (m[3].toLowerCase() === 'pm') h += 12;
      hours = h; minutes = m[2] ? Number(m[2]) : 0;
    } else {
      hours = Number(m[4]); minutes = Number(m[5]);
    }
    if (hours > 23 || minutes > 59) hours = null;
    else text = text.replace(TIME, ' ');
  }

  let due: number | null = null;
  if (hours !== null || dayOffset !== null) {
    const date = new Date(now);
    date.setSeconds(0, 0);
    date.setDate(date.getDate() + (dayOffset ?? 0));
    date.setHours(hours ?? 9, hours !== null ? minutes : 0);
    // "5pm" with no day, already past today → tomorrow
    if (dayOffset === null && date.getTime() <= now.getTime()) date.setDate(date.getDate() + 1);
    due = date.getTime();
  }

  const title = text.replace(/\s+/g, ' ').replace(/\s+(at|by|on)$/i, '').trim();
  return { title: title || input.trim(), due, tag, priority };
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

/** List names that hold items rather than to-dos, where "milk, eggs, bread" always means three things. */
export const isItemList = (name: string) => /grocer|shopping|\bshop\b|market|pantry|packing|\bpack\b|supplies|ingredients|to buy|wish ?list|gifts?\b/i.test(name);

/**
 * Commas split a sentence into items when it reads like a list: always on item lists (groceries, packing), and
 * elsewhere when there are 3 or more short pieces ("lettuce, tomato, bread"). "Call mom, ask about Sunday" stays whole.
 */
function splitCommas(sentence: string, itemList: boolean): string[] {
  const parts = sentence.split(/\s*,\s*/).map((p) => p.replace(/^(?:and|or|&)\s+/i, '').trim()).filter(Boolean);
  if (parts.length < 2) return [sentence];
  const listLike = parts.length >= 3 && parts.every((p) => p.split(/\s+/).length <= 3);
  return itemList || listLike ? parts : [sentence];
}

/**
 * Splits typed or pasted text into separate tasks: one per line, per ";", and per sentence ("Buy stamps. Call the
 * bank tomorrow. Water plants"), plus comma lists (see splitCommas). List bullets ("- ", "• ", "1. ") are dropped.
 * Short words like "Dr." don't end a sentence.
 */
export function splitTasks(input: string, opts: { itemList?: boolean } = {}): string[] {
  const out: string[] = [];
  for (const line of input.split(/\r?\n|;/)) {
    const text = line.replace(/^\s*(?:[-*•–]|\d{1,2}[.)])\s+/, '').trim();
    if (!text) continue;
    let start = 0;
    const end = /([.!?]+)\s+(?=\S)/g;
    let m: RegExpExecArray | null;
    while ((m = end.exec(text))) {
      const before = text.slice(start, m.index).split(/\s+/).pop() ?? '';
      const word = before.toLowerCase().replace(/\.$/, '');
      if (m[1] === '.' && (ABBREVIATIONS.has(word) || /^[a-z]$/i.test(word))) continue;
      out.push(text.slice(start, m.index));
      start = m.index + m[0].length;
    }
    out.push(text.slice(start));
  }
  return out
    .map((s) => s.trim().replace(/[.]+$/, '').trim())
    .flatMap((s) => splitCommas(s, !!opts.itemList))
    .filter(Boolean);
}
