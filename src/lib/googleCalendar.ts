import { addDays, dayKey, startOfDay } from './calendar.ts';

/*
 * Reading Google Calendar events: which ones to ask for, and what to keep of the answer. The app asks for read-only
 * access to events, keeps only what it shows, and leaves everything on the device.
 */

export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
export const MAX_EVENTS = 1000;

export type GoogleEvent = {
  id: string; title: string;
  start: number;
  /** when it's over; for all-day events, the midnight after its last day */
  end: number;
  allDay: boolean;
  place: string | null;
  /** its page in Google Calendar */
  link: string | null;
};

const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Last month through the next three: what the month view can reach without asking again. */
export function eventRange(now: number): { from: number; to: number } {
  const today = startOfDay(now);
  return { from: addDays(today, -31), to: addDays(today, 93) };
}

export function eventsUrl(now: number, page?: string): string {
  const { from, to } = eventRange(now);
  const q = new URLSearchParams({
    timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250',
    fields: 'summary,nextPageToken,items(id,status,eventType,summary,location,start,end,htmlLink)', // nothing else is sent to us
    ...(page ? { pageToken: page } : {}),
  });
  return `https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`;
}

/** A start or end: a moment, or for all-day events a date, read as midnight here and not in London. */
function moment(raw: unknown): { at: number; allDay: boolean } | null {
  const r = obj(raw);
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(r.date, 10));
  const at = date ? new Date(+date[1], +date[2] - 1, +date[3]).getTime() : Date.parse(text(r.dateTime, 40));
  return Number.isNaN(at) ? null : { at, allDay: !!date };
}

function link(raw: unknown): string | null {
  try {
    const u = new URL(text(raw, 2000));
    return u.protocol === 'https:' && (u.hostname === 'calendar.google.com' || (u.hostname === 'www.google.com' && u.pathname.startsWith('/calendar'))) ? u.href : null;
  } catch { return null; }
}

/** Opens in the account that was connected. Without it Google uses the browser's first account, and can't find the event there. */
export function inAccount(url: string, owner: string | null): string {
  if (!owner) return url;
  const u = new URL(url);
  u.searchParams.set('authuser', owner);
  return u.href;
}

/** Google's own "new event" page, filled in from a task. It needs no permission: nothing is added until they press Save there. */
export function addLink(task: { id: string; title: string; due: number }, owner: string | null): string {
  const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: task.title.trim().slice(0, 300) || 'Task', dates: `${utc(task.due)}/${utc(task.due + 30 * 60000)}`,
    details: `From Plan & Figure: https://planandfigure.com/?task=${encodeURIComponent(task.id)}`,
  });
  return inAccount(`https://calendar.google.com/calendar/render?${q}`, owner);
}

/** One page of Google's answer. Cancelled events and "working from home" markers are left out. */
export function readEvents(raw: unknown): { events: GoogleEvent[]; next: string | null; owner: string | null } {
  const r = obj(raw);
  const events: GoogleEvent[] = [];
  for (const e of (Array.isArray(r.items) ? r.items : []).map(obj)) {
    const start = moment(e.start);
    const end = moment(e.end);
    const id = text(e.id, 1100);
    if (!start || !id || e.status === 'cancelled' || e.eventType === 'workingLocation') continue;
    events.push({
      id, title: text(e.summary, 300) || 'Busy', start: start.at, end: Math.max(end?.at ?? start.at, start.at), allDay: start.allDay,
      place: text(e.location, 300) || null, link: link(e.htmlLink),
    });
  }
  const owner = text(r.summary, 254); // the main calendar is named after its owner's email address
  return { events, next: text(r.nextPageToken, 2000) || null, owner: owner.includes('@') ? owner : null };
}

/** Events by day, on every day they touch: all-day ones first, then by time. */
export function eventsByDay(events: GoogleEvent[]): Map<string, GoogleEvent[]> {
  const out = new Map<string, GoogleEvent[]>();
  for (const e of [...events].sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start)) {
    let day = startOfDay(e.start);
    // something that ends at midnight doesn't touch the next day; the limit is for events left running for years
    for (let n = 0; n < 130 && (n === 0 || day < e.end); n++, day = addDays(day, 1)) {
      const k = dayKey(day);
      const there = out.get(k);
      if (there) there.push(e); else out.set(k, [e]);
    }
  }
  return out;
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
const date = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/** An event's time on one of its days: "9:00 am", "All day", or "Until 1:00 am" on the day it runs into. */
export function timeOn(e: GoogleEvent, day: number): string {
  if (e.allDay) return 'All day';
  if (dayKey(e.start) === dayKey(day)) return clock(e.start);
  return e.end >= addDays(startOfDay(day), 1) ? 'All day' : `Until ${clock(e.end)}`;
}

/** Longer than a week, such as a long stay: shown once for the whole view, because repeating it on every day buries the rest. */
export const isLong = (e: GoogleEvent) => e.end > addDays(e.start, 7);

/** The long events that touch the days from `from` up to `to`, first to finish first. */
export const longEvents = (events: GoogleEvent[], from: number, to: number) =>
  events.filter((e) => isLong(e) && e.start < to && e.end > from).sort((a, b) => a.end - b.end);

const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
/** A long event's dates beside its name: "Until Jan 31", or "Jan 4 to Jan 31" when it hasn't started by `from`. */
export function sayLong(e: GoogleEvent, from: number): string {
  const last = shortDate(e.allDay ? addDays(e.end, -1) : e.end);
  return e.start < from ? `Until ${last}` : `${shortDate(e.start)} to ${last}`;
}

/** The whole time: "Thu, Dec 24, 9:00 am to 10:00 am", "Thu, Dec 24 to Sun, Dec 27". */
export function sayWhen(e: GoogleEvent): string {
  if (e.allDay) {
    const last = addDays(e.end, -1);
    return last > e.start ? `${date(e.start)} to ${date(last)}` : `${date(e.start)}, all day`;
  }
  if (e.end <= e.start) return `${date(e.start)}, ${clock(e.start)}`;
  return `${date(e.start)}, ${clock(e.start)} to ${dayKey(e.start) === dayKey(e.end) ? '' : `${date(e.end)}, `}${clock(e.end)}`;
}

/** When a task made from an event is due: as it starts, or 9 am for one that lasts all day. */
export const eventDue = (e: GoogleEvent) => (e.allDay ? new Date(e.start).setHours(9, 0, 0, 0) : e.start);

/** Made-up events for trying the demo. */
export function sampleEvents(now: number): GoogleEvent[] {
  const at = (day: number, h: number, m = 0) => new Date(addDays(startOfDay(now), day)).setHours(h, m, 0, 0);
  const e = (id: string, title: string, start: number, end: number, place: string | null = null, allDay = false): GoogleEvent =>
    ({ id: `sample-${id}`, title, start, end, allDay, place, link: null });
  return [
    e('call', 'Team call', at(1, 10), at(1, 10, 30)),
    e('brunch', 'Brunch with Sam', at(2, 11), at(2, 12, 30), 'Harbor Street Café'),
    e('dentist', 'Dentist', at(4, 9), at(4, 10), '200 Example Ave'),
    e('trip', 'Short trip', at(5, 0), at(7, 0), 'San José', true),
  ];
}
