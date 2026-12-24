import { addDays, startOfDay } from './calendar.ts';

/*
 * "Plan for me": a guess at how long each task takes, and a day for each one before a finish date. All of it is simple
 * arithmetic on the device; nothing is sent anywhere.
 */

/** The times − and + step through, in minutes. */
export const STEPS = [5, 10, 15, 30, 45, 60, 90, 120, 180, 240, 360, 480];
export const DAILY = [30, 60, 120, 240];
/** The furthest a plan can reach, in days. */
export const MAX_DAYS = 90;

const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
const QUICK = 'call|phone|ring|text|message|email|send|reply|respond|rsvp|book|order|pay|confirm|cancel|renew|schedule|invite|remind|ask|tell|print|post|mail|return|drop off|pick up|sign|download|upload|submit|water|charge|check';
const LONG = /\b(deep clean|declutter|paint|assemble|build|install|repair|renovate|garden|yard work|study|essay|report|presentation|taxes|tax return|portfolio|move (?:house|out|in|apartments?))\b/;
const HOUR = /\b(groceries|grocery|shop|shopping|clean|cook|bake|laundry|iron|gym|workout|exercise|yoga|run|hike|doctor|dentist|vet|appointment|haircut|meeting|interview|class|lesson|lunch|dinner|brunch|write|draft|design|prepare|prep|research|pack|organi[sz]e|practi[cs]e|budget|wash the car)\b/;

/** Minutes a task probably takes: what it says ("30 min"), or a guess from its words. */
export function guessMinutes(title: string): number {
  const t = title.toLowerCase();
  const half = /\bhalf an hour\b|\bhalf hour\b/.test(t);
  const hours = t.match(/\b(\d+(?:\.\d+)?|an?|one|two|three|four|five)[\s-]*(?:hours?|hrs?|h)\b/);
  const mins = t.match(/\b(\d+)(?:[\s-]*(?:minutes?|mins?)|m)\b/);
  if (half) return 30;
  if (hours || mins) {
    const h = hours ? NUMBERS[hours[1]] ?? Number(hours[1]) : 0;
    const said = Math.round(h * 60) + (mins ? Number(mins[1]) : 0);
    if (said > 0) return Math.min(480, Math.max(5, said));
  }
  if (new RegExp(`^(?:${QUICK})\\b`).test(t)) return 15; // "Book the dentist" is a call, not the visit
  if (LONG.test(t)) return 90;
  if (HOUR.test(t)) return 60;
  return 30;
}

/** The next time up or down from here. */
export function stepMinutes(m: number, by: 1 | -1): number {
  return by > 0 ? STEPS.find((s) => s > m) ?? m : [...STEPS].reverse().find((s) => s < m) ?? m;
}

/** "45 min", "1 hr", "1 hr 30" */
export function sayMinutes(m: number): string {
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} hr ${m % 60}` : `${m / 60} hr`;
}

/** The first day worth planning: today, until the evening. */
export function firstDay(now: number): number {
  return new Date(now).getHours() < 19 ? startOfDay(now) : addDays(startOfDay(now), 1);
}

export function daysBetween(first: number, last: number): number[] {
  const out: number[] = [];
  for (let d = startOfDay(first); d <= last && out.length <= MAX_DAYS; d = addDays(d, 1)) out.push(d);
  return out;
}

export const isWeekend = (day: number) => [0, 6].includes(new Date(day).getDay());

/** When a task planned for `day` is due: 9 am, or 8 pm today once the morning has gone. */
export function plannedDue(day: number, now: number): number {
  const at = (h: number) => { const d = new Date(day); d.setHours(h, 0, 0, 0); return d.getTime(); };
  return at(9) > now ? at(9) : at(20) > now ? at(20) : now + 3_600_000;
}

export type PlanTask = { id: string; minutes: number };
export type PlanDay = { day: number; /** minutes already on the calendar */ busy: number; /** false: only what people move there */ open: boolean };
export type Plan = { /** task id → day */ at: Record<string, number>; /** tasks there was no room for */ over: string[] };

/**
 * Gives each task a day. Tasks keep their order, days stay as light and even as they can, and earlier days win ties.
 * A day never goes past `limit`, except that a task longer than the limit gets an otherwise empty day to itself.
 * `pinned` tasks stay where people put them.
 */
export function planDays(tasks: PlanTask[], days: PlanDay[], limit: number, pinned: Record<string, number> = {}): Plan {
  const at: Record<string, number> = {};
  const busy = days.map((d) => d.busy);
  for (const t of tasks) {
    const i = t.id in pinned ? days.findIndex((d) => d.day === pinned[t.id]) : -1;
    if (i >= 0) { at[t.id] = days[i].day; busy[i] += t.minutes; }
  }
  const rest = tasks.filter((t) => !(t.id in at));
  const open = days.map((_, i) => i).filter((i) => days[i].open);
  const n = rest.length;
  const fits = (load: number, minutes: number, alone: boolean) => load + minutes <= limit || (alone && load === 0);

  // best[i]: the lowest cost of giving the first i tasks a day so far; from[d][i]: where day d's share of them starts
  let best = Array.from({ length: n + 1 }, (_, i) => (i ? Infinity : 0));
  const from: number[][] = [];
  open.forEach((d, turn) => {
    const next = [...best];
    const start = Array.from({ length: n + 1 }, (_, i) => i);
    for (let a = 0; a < n; a++) {
      if (best[a] === Infinity) continue;
      let sum = 0;
      for (let b = a; b < n; b++) {
        sum += rest[b].minutes;
        if (!fits(busy[d], sum, a === b)) break;
        const cost = best[a] + sum * (sum + 2 * busy[d]) + turn * sum * 0.001;
        if (cost < next[b + 1]) { next[b + 1] = cost; start[b + 1] = a; }
      }
    }
    from.push(start);
    best = next;
  });
  if (best[n] < Infinity) {
    for (let turn = open.length - 1, i = n; turn >= 0 && i > 0; turn--) {
      const a = from[turn][i];
      for (let k = a; k < i; k++) at[rest[k].id] = days[open[turn]].day;
      i = a;
    }
    return { at, over: [] };
  }

  // no room in that order: fit in as many as possible, whatever the order
  const pack = (order: PlanTask[], tight = false): Plan => {
    const load = [...busy];
    const got: Plan = { at: { ...at }, over: [] };
    for (const t of order) {
      const d = open.filter((i) => fits(load[i], t.minutes, true)).sort((x, y) => (tight ? load[y] - load[x] : load[x] - load[y]) || x - y)[0];
      if (d === undefined) got.over.push(t.id);
      else { got.at[t.id] = days[d].day; load[d] += t.minutes; }
    }
    return got;
  };
  const long = [...rest].sort((a, b) => b.minutes - a.minutes);
  const brief = [...rest].sort((a, b) => a.minutes - b.minutes);
  const tries = [pack(rest), pack(rest, true), pack(long), pack(long, true), pack(brief), pack(brief, true)];
  const winner = tries.reduce((a, b) => (b.over.length < a.over.length ? b : a));
  const left = new Set(winner.over);
  return { at: winner.at, over: rest.filter((t) => left.has(t.id)).map((t) => t.id) };
}
