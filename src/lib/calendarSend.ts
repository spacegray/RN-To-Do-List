import { addDays, startOfDay } from './calendar.ts';

/*
 * Sending tasks to Google Calendar. They go to a calendar the app makes for itself, with a permission that covers only
 * calendars it made, so the person's own events can't be changed. Every round asks Google what's there and sends only
 * the difference: a round that stopped halfway, or another device's changes, sort themselves out on the next one.
 * No React Native imports, so this runs under `node --test`.
 */

export const SEND_SCOPE = 'https://www.googleapis.com/auth/calendar.app.created';
export const CALENDAR_NAME = 'Plan & Figure';
const API = 'https://www.googleapis.com/calendar/v3/calendars';
const LIST = 'https://www.googleapis.com/calendar/v3/users/me/calendarList';
const MARK = 'planandfigure';
const MAX = 500;
const HALF_HOUR = 30 * 60000;

export type Wanted = { task: string; title: string; due: number };
type TaskLike = { id: string; title: string; done: boolean; due: number | null; listId: string };

/** The tasks that belong on the calendar: dated, not done, on an active list, and at most a month overdue. */
export function wantedEvents(tasks: TaskLike[], activeLists: Set<string>, now: number): Wanted[] {
  const from = addDays(startOfDay(now), -31);
  return tasks
    .filter((t) => !t.done && t.due != null && t.due >= from && activeLists.has(t.listId))
    .map((t) => ({ task: t.id, title: t.title.trim() || 'Task', due: t.due! }))
    .sort((a, b) => a.due - b.due || (a.task < b.task ? -1 : 1))
    .slice(0, MAX);
}

/** A short fingerprint, to see whether something changed without keeping a copy of it. */
function print(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${h.toString(36)}.${text.length}`;
}
const stamp = (w: Wanted) => print(`${w.due}|${w.title}`);
/** One fingerprint for everything that should be there. */
export const signature = (wanted: Wanted[]) => print(wanted.map((w) => `${w.task}|${stamp(w)}`).join('\n'));

export function eventBody(w: Wanted) {
  return {
    summary: w.title.slice(0, 1000),
    description: `From your Plan & Figure tasks. Change it there: changes made here aren't sent back.\nhttps://planandfigure.com/?task=${encodeURIComponent(w.task)}`,
    start: { dateTime: new Date(w.due).toISOString() },
    end: { dateTime: new Date(w.due + HALF_HOUR).toISOString() },
    transparency: 'transparent', // a task doesn't make them busy
    reminders: { useDefault: false, overrides: [] }, // the app does the reminding
    extendedProperties: { private: { app: MARK, task: w.task, stamp: stamp(w) } },
  };
}

export type There = { id: string; task: string; stamp: string };
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** The app's own events in Google's answer. Anything the person added to that calendar by hand is left out, so it's never touched. */
export function readThere(raw: unknown): { there: There[]; next: string } {
  const r = obj(raw);
  const there: There[] = [];
  for (const e of Array.isArray(r.items) ? r.items.map(obj) : []) {
    const p = obj(obj(e.extendedProperties).private);
    if (p.app === MARK && str(e.id) && str(p.task) && e.status !== 'cancelled') there.push({ id: str(e.id), task: str(p.task), stamp: str(p.stamp) });
  }
  return { there, next: str(r.nextPageToken) };
}

export function planSend(wanted: Wanted[], there: There[]): { add: Wanted[]; change: { id: string; to: Wanted }[]; remove: string[] } {
  const byTask = new Map(wanted.map((w) => [w.task, w]));
  const seen = new Set<string>();
  const change: { id: string; to: Wanted }[] = [];
  const remove: string[] = [];
  for (const e of there) {
    const w = byTask.get(e.task);
    if (!w || seen.has(e.task)) { remove.push(e.id); continue; } // finished, deleted, or sent twice by two devices at once
    seen.add(e.task);
    if (e.stamp !== stamp(w)) change.push({ id: e.id, to: w });
  }
  return { add: wanted.filter((w) => !seen.has(w.task)), change, remove };
}

// ---- Talking to Google -------------------------------------------------------------------------------------------

/** expired: ask for permission again. gone: the calendar isn't there. slow: too many requests. denied: not allowed. */
export type SendFailure = 'expired' | 'gone' | 'slow' | 'denied' | 'failed' | 'stopped';
export class SendError extends Error {
  why: SendFailure;
  constructor(why: SendFailure) { super(why); this.why = why; }
}

export type Line = {
  token: string;
  fetch: typeof fetch;
  /** true once the answer no longer matters, such as after signing out */
  stopped: () => boolean;
  wait: (ms: number) => Promise<void>;
};

async function ask(line: Line, method: string, path: string, body?: object, base = API): Promise<unknown> {
  for (let tries = 0; ; tries++) {
    if (line.stopped()) throw new SendError('stopped');
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 15000);
    let r: Response;
    let answer: unknown = null;
    try {
      r = await line.fetch(`${base}${path}`, {
        method, signal: stop.signal,
        headers: { Authorization: `Bearer ${line.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      answer = await r.json().catch(() => null); // a delete answers with nothing
    } catch { throw new SendError('failed'); } finally { clearTimeout(timer); }
    if (r.ok) return answer;
    if (r.status === 401) throw new SendError('expired');
    if (r.status === 404 || r.status === 410) throw new SendError('gone');
    const errors = obj(obj(answer).error).errors;
    const reason = str(obj(Array.isArray(errors) ? errors[0] : null).reason);
    const slow = r.status === 429 || (r.status === 403 && /limit|quota/i.test(reason));
    if ((slow || r.status >= 500) && tries < 2) { await line.wait(1000 * 2 ** tries); continue; }
    throw new SendError(slow ? 'slow' : r.status === 403 ? 'denied' : 'failed');
  }
}
const at = (cal: string) => `/${encodeURIComponent(cal)}`;

/**
 * Fails with 'gone' unless the calendar is in the person's list. One they removed from the list can still exist and take
 * events without a complaint, so asking for the calendar itself isn't enough: the tasks would go where nobody sees them.
 */
async function listed(line: Line, cal: string): Promise<{ shown: boolean }> {
  const entry = obj(await ask(line, 'GET', at(cal), undefined, LIST));
  if (entry.deleted === true) throw new SendError('gone');
  return { shown: entry.hidden !== true && entry.selected === true };
}
export const checkListed = async (line: Line, cal: string): Promise<void> => { await listed(line, cal); };

/** The app's calendar: the first of these that's still in their list, put back on show if it was hidden, or a new one. */
export async function findOrMakeCalendar(line: Line, known: (string | null)[]): Promise<string> {
  for (const id of new Set(known)) {
    if (!id) continue;
    try {
      const { shown } = await listed(line, id);
      if (!shown) await ask(line, 'PATCH', at(id), { hidden: false, selected: true }, LIST);
      return id;
    } catch (e) { if (!(e instanceof SendError && (e.why === 'gone' || e.why === 'denied'))) throw e; }
  }
  const id = str(obj(await ask(line, 'POST', '', { summary: CALENDAR_NAME })).id);
  if (!id) throw new SendError('failed');
  return id;
}

export async function deleteCalendar(line: Line, cal: string): Promise<void> {
  try { await ask(line, 'DELETE', at(cal)); } catch (e) { if (!(e instanceof SendError && e.why === 'gone')) throw e; }
}

/** Makes the calendar match the tasks. One request at a time: Google limits fast changes to a single calendar. */
export async function sendTasks(line: Line, cal: string, wanted: Wanted[]): Promise<void> {
  const events = `${at(cal)}/events`;
  const there: There[] = [];
  let page = '';
  do {
    const q = new URLSearchParams({
      privateExtendedProperty: `app=${MARK}`, maxResults: '2500', fields: 'nextPageToken,items(id,status,extendedProperties/private)', ...(page ? { pageToken: page } : {}),
    });
    const got = readThere(await ask(line, 'GET', `${events}?${q}`));
    there.push(...got.there);
    page = got.next;
  } while (page);
  const { add, change, remove } = planSend(wanted, there);
  const one = (id: string) => `${events}/${encodeURIComponent(id)}`;
  // someone may have deleted an event in Google since the list was read
  const unlessGone = async (work: Promise<unknown>, otherwise?: () => Promise<unknown>) => {
    try { await work; } catch (e) { if (!(e instanceof SendError && e.why === 'gone')) throw e; await otherwise?.(); }
  };
  for (const c of change) await unlessGone(ask(line, 'PUT', one(c.id), eventBody(c.to)), () => ask(line, 'POST', events, eventBody(c.to)));
  for (const w of add) await ask(line, 'POST', events, eventBody(w));
  for (const id of remove) await unlessGone(ask(line, 'DELETE', one(id)));
}
