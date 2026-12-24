/*
 * Suggestions while a time is being typed: "7" → 7:00 pm or 7:00 am. Pure functions, so they can be tested.
 */

/** Minutes after midnight, for a finished time ("7:30 pm", "19:30", "noon"); null for anything else. */
export function readTime(typed: string): number | null {
  const s = typed.trim().toLowerCase();
  if (/^(12 ?)?noon$/.test(s)) return 720;
  if (s === 'midnight') return 0;
  const m = s.match(/^(\d{1,2})(?:[:.]([0-5]\d))?\s*(?:([ap])\.?m?\.?)?$/);
  if (!m || (!m[2] && !m[3])) return null;
  const h = Number(m[1]);
  if (m[3]) return h >= 1 && h <= 12 ? (h % 12 + (m[3] === 'p' ? 12 : 0)) * 60 + Number(m[2] ?? 0) : null;
  return h <= 23 ? h * 60 + Number(m[2]) : null;
}

/** 1170 → "7:30 pm" */
export function sayTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

const MOST = 4;

/**
 * Up to four times that fit what's typed so far, likeliest first. With nothing typed: the hours after `after` (the plan
 * before it), or a few usual ones. Empty when the words aren't a time, or are already one of ours.
 */
export function suggestTimes(typed: string, after: number | null = null): string[] {
  const s = typed.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) {
    const next = after === null ? [540, 720, 900, 1140] : [1, 2, 3, 4].map((n) => (Math.floor(after / 60) + n) * 60).filter((t) => t < 1440);
    return next.map(sayTime);
  }
  if (/^(12 ?)?no(on?)?$/.test(s)) return [sayTime(720)];
  if (/^midn(i(g(ht?)?)?)?$/.test(s)) return [sayTime(0)];
  // "7", "7:3", "7.30", "730", "7p", "7:30 pm"
  const m = s.match(/^(\d{1,2})(?:[:.](\d{0,2}))?\s?(?:([ap])\.?m?\.?)?$/) ?? s.match(/^(\d{1,2})([0-5]\d)\s?(?:([ap])\.?m?\.?)?$/);
  if (!m) return [];
  const h = Number(m[1]);
  const min = m[2] ?? '';
  if (h > 23 || (m[3] && (h < 1 || h > 12)) || /^[6-9]/.test(min)) return [];
  const minutes = min.length === 2 ? [Number(min)] : min ? [Number(min) * 10, Number(min) * 10 + 5] : m[3] || h === 0 || h > 12 ? [0, 15, 30, 45] : [0, 30];
  // "19" and "07:30" are 24-hour times. Otherwise 1 to 7 and 12 are mostly afternoon and evening, 8 to 11 morning
  const halves = m[3] ? [m[3] === 'p' ? 12 : 0] : h === 0 || h > 12 ? [null] : m[1].length === 2 && m[1][0] === '0' ? [0] : h <= 7 || h === 12 ? [12, 0] : [0, 12];
  const found = halves.flatMap((half) => minutes.map((x) => (half === null ? h : (h % 12) + half) * 60 + x)).map(sayTime);
  return found.includes(s) ? [] : found.slice(0, MOST);
}

// in a task, a bare number is only a time after "at" or "by", or after a day: "Dinner at 7", "Lunch Friday 1"
const LEAD = /(?:^|\s)(?:at|by|today|tonight|tomorrow|tmrw|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\s+$/i;
const PART = /(\d{1,2}(?:[:.]\d?)?\s?(?:[ap])?|\d{1,2}[:.][0-5]\d\s?[ap])$/i;

/** For a task being typed: times that would finish it, each with the whole text it makes. */
export function finishTime(text: string): { label: string; text: string }[] {
  const part = text.match(PART);
  if (!part || part.index === undefined) return [];
  const lead = text.slice(0, part.index);
  if (!LEAD.test(lead)) return [];
  return suggestTimes(part[0]).map((label) => ({ label, text: lead + label }));
}
