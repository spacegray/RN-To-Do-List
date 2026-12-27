import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SendError, checkListed, deleteCalendar, eventBody, findOrMakeCalendar, planSend, sendTasks, signature, wantedEvents, type Line, type Wanted } from '../src/lib/calendarSend.ts';

const at = (d: number, h = 9) => new Date(2026, 11, d, h).getTime();
const task = (id: string, o: object = {}) => ({ id, title: `Task ${id}`, done: false, due: at(26) as number | null, listId: 'l', ...o });
const w = (t: string, due = at(26), title = `Task ${t}`): Wanted => ({ task: t, title, due });

/** A small stand-in for Google Calendar that keeps calendars and events. */
function fakeGoogle() {
  const cals = new Map<string, Map<string, Record<string, unknown>>>();
  const list = new Map<string, { hidden?: boolean; selected?: boolean }>(); // what the person sees in Google Calendar
  const log: string[] = [];
  const fail: number[] = []; // statuses to answer with first
  let n = 0;
  const answer = (status: number, body: unknown = null) => new Response(status === 204 ? null : JSON.stringify(body), { status });
  const go = async (url: string | URL | Request, init?: RequestInit) => {
    const u = new URL(String(url));
    const entry = u.pathname.match(/\/users\/me\/calendarList\/(.+)$/)?.[1];
    const [, cal, , id] = u.pathname.replace('/calendar/v3/calendars', '').split('/').map(decodeURIComponent);
    const m = init?.method ?? 'GET';
    log.push(entry ? `${m} list` : `${m}${id ? ' event' : u.pathname.endsWith('/events') ? ' events' : ' calendar'}`);
    const s = fail.shift();
    if (s) return answer(s, { error: { errors: [{ reason: s === 403 ? 'rateLimitExceeded' : 'x' }] } });
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
    if (entry) {
      const e = list.get(decodeURIComponent(entry));
      if (!e) return answer(404);
      if (m === 'PATCH') Object.assign(e, body);
      return answer(200, { id: entry, ...e });
    }
    if (!cal) { const c = `cal${++n}`; cals.set(c, new Map()); list.set(c, { selected: true }); return answer(200, { id: c }); }
    const events = cals.get(cal);
    if (!events) return answer(404);
    if (!u.pathname.includes('/events')) { if (m === 'DELETE') { cals.delete(cal); list.delete(cal); return answer(204); } return answer(200, { id: cal }); }
    if (id) {
      if (!events.has(id)) return answer(410);
      if (m === 'DELETE') { events.delete(id); return answer(204); }
      events.set(id, { ...body, id }); return answer(200, { id });
    }
    if (m === 'POST') { const e = `e${++n}`; events.set(e, { ...body, id: e }); return answer(200, { id: e }); }
    // two to a page, so paging is exercised
    const all = [...events.values()]; const from = Number(u.searchParams.get('pageToken') ?? 0);
    return answer(200, { items: all.slice(from, from + 2), ...(from + 2 < all.length ? { nextPageToken: String(from + 2) } : {}) });
  };
  const line: Line = { token: 't', fetch: go as typeof fetch, stopped: () => false, wait: async () => {} };
  const titles = (cal: string) => [...cals.get(cal)!.values()].map((e) => e.summary).sort();
  return { cals, list, log, fail, line, titles };
}
const why = (x: string) => (e: unknown) => e instanceof SendError && e.why === x;

test('only dated, open tasks on active lists go, and nothing long overdue', () => {
  const got = wantedEvents([
    task('b', { due: at(27) }), task('a'), task('done', { done: true }), task('undated', { due: null }),
    task('saved', { listId: 'shelf' }), task('late', { due: at(10) }), task('old', { due: new Date(2026, 9, 1).getTime() }),
  ], new Set(['l']), at(24));
  assert.deepEqual(got.map((x) => x.task), ['late', 'a', 'b']);
});

test('an event is half an hour, leaves them free, and links to the task', () => {
  const e = eventBody(w('a'));
  assert.equal(Date.parse(e.end.dateTime) - Date.parse(e.start.dateTime), 30 * 60000);
  assert.equal(e.transparency, 'transparent');
  assert.ok(e.description.includes('?task=a'));
});

test('sends only what changed, and clears doubles', () => {
  const s = (x: Wanted) => eventBody(x).extendedProperties.private.stamp;
  const plan = planSend([w('same'), w('moved', at(28)), w('new')], [
    { id: '1', task: 'same', stamp: s(w('same')) }, { id: '2', task: 'moved', stamp: s(w('moved')) },
    { id: '3', task: 'gone', stamp: 'x' }, { id: '4', task: 'same', stamp: s(w('same')) },
  ]);
  assert.deepEqual(plan.add.map((x) => x.task), ['new']);
  assert.deepEqual(plan.change.map((x) => x.id), ['2']);
  assert.deepEqual(plan.remove, ['3', '4']);
});

test('the signature changes with a title, a time or a task', () => {
  const base = signature([w('a'), w('b')]);
  assert.equal(base, signature([w('a'), w('b')]));
  for (const other of [[w('a')], [w('a', at(27)), w('b')], [w('a', at(26), 'New'), w('b')]]) assert.notEqual(base, signature(other));
});

test('the calendar ends up matching the tasks, and a second round sends nothing', async () => {
  const g = fakeGoogle();
  const cal = await findOrMakeCalendar(g.line, [null, null]);
  await sendTasks(g.line, cal, [w('a'), w('b'), w('c')]);
  assert.deepEqual(g.titles(cal), ['Task a', 'Task b', 'Task c']);
  await sendTasks(g.line, cal, [w('a', at(28), 'Renamed'), w('c'), w('d')]);
  assert.deepEqual(g.titles(cal), ['Renamed', 'Task c', 'Task d']);
  g.log.length = 0;
  await sendTasks(g.line, cal, [w('a', at(28), 'Renamed'), w('c'), w('d')]);
  assert.ok(g.log.every((l) => l === 'GET events'));
});

test('events someone added to that calendar by hand are never touched', async () => {
  const g = fakeGoogle();
  const cal = await findOrMakeCalendar(g.line, []);
  g.cals.get(cal)!.set('mine', { id: 'mine', summary: 'Added by hand' });
  await sendTasks(g.line, cal, [w('a')]);
  await sendTasks(g.line, cal, []);
  assert.deepEqual(g.titles(cal), ['Added by hand']);
});

test('a second device uses the calendar the first one made; a deleted one is replaced', async () => {
  const g = fakeGoogle();
  const cal = await findOrMakeCalendar(g.line, [null, null]);
  assert.equal(await findOrMakeCalendar(g.line, [null, cal]), cal);
  await deleteCalendar(g.line, cal);
  await deleteCalendar(g.line, cal); // already gone is fine
  assert.notEqual(await findOrMakeCalendar(g.line, [cal, cal]), cal);
});

test('a calendar removed from their list is replaced, though it still exists', async () => {
  const g = fakeGoogle();
  const cal = await findOrMakeCalendar(g.line, []);
  g.list.delete(cal);
  await sendTasks(g.line, cal, [w('a')]); // Google takes the event, but nobody can see it
  await assert.rejects(checkListed(g.line, cal), why('gone'));
  const next = await findOrMakeCalendar(g.line, [cal]);
  assert.notEqual(next, cal);
  await checkListed(g.line, next);
});

test('a hidden calendar is shown again when they ask for sending, and a check leaves it as they had it', async () => {
  const g = fakeGoogle();
  const cal = await findOrMakeCalendar(g.line, []);
  g.list.set(cal, { hidden: true });
  await checkListed(g.line, cal);
  assert.equal(g.list.get(cal)!.hidden, true);
  assert.equal(await findOrMakeCalendar(g.line, [cal]), cal);
  assert.deepEqual(g.list.get(cal), { hidden: false, selected: true });
});

test('waits and tries again when Google asks for a pause, then gives up kindly', async () => {
  const g = fakeGoogle();
  const cal = await findOrMakeCalendar(g.line, []);
  g.fail.push(403, 429);
  await sendTasks(g.line, cal, [w('a')]);
  assert.deepEqual(g.titles(cal), ['Task a']);
  g.fail.push(429, 429, 429);
  await assert.rejects(sendTasks(g.line, cal, []), why('slow'));
});

test('says why it stopped: permission ran out, calendar deleted, signed out', async () => {
  const g = fakeGoogle();
  const cal = await findOrMakeCalendar(g.line, []);
  g.fail.push(401);
  await assert.rejects(sendTasks(g.line, cal, [w('a')]), why('expired'));
  await assert.rejects(sendTasks(g.line, 'nope', [w('a')]), why('gone'));
  await assert.rejects(sendTasks({ ...g.line, stopped: () => true }, cal, [w('a')]), why('stopped'));
  assert.deepEqual(g.titles(cal), []);
});
