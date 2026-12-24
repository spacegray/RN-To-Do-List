import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey } from '../src/lib/calendar.ts';
import { addLink, eventDue, eventsByDay, eventsUrl, inAccount, isLong, longEvents, readEvents, sampleEvents, sayLong, sayWhen, timeOn, type GoogleEvent } from '../src/lib/googleCalendar.ts';

const at = (d: number, h = 0, m = 0) => new Date(2026, 11, d, h, m).getTime();
const ev = (o: Partial<GoogleEvent>): GoogleEvent => ({ id: 'a', title: 'A', start: at(24, 9), end: at(24, 10), allDay: false, place: null, link: null, ...o });

test('asks for read-only basics from last month to three months ahead', () => {
  const u = new URL(eventsUrl(at(24, 15), 'next&page'));
  assert.equal(u.pathname, '/calendar/v3/calendars/primary/events');
  assert.equal(u.searchParams.get('singleEvents'), 'true');
  assert.equal(u.searchParams.get('pageToken'), 'next&page');
  assert.equal(Date.parse(u.searchParams.get('timeMin')!), new Date(2026, 10, 23).getTime());
  assert.doesNotMatch(u.searchParams.get('fields')!, /attendees|description|conference/);
});

test('reads timed and all-day events, and skips what should not show', () => {
  const { events, next, owner } = readEvents({ summary: 'me@example.com', nextPageToken: 'p2', items: [
    { id: '1', summary: ' Dentist ', location: '200 Example Ave', start: { dateTime: '2026-12-28T09:00:00-08:00' }, end: { dateTime: '2026-12-28T10:00:00-08:00' }, htmlLink: 'https://www.google.com/calendar/event?eid=x' },
    { id: '2', summary: 'Trip', start: { date: '2026-12-24' }, end: { date: '2026-12-27' }, htmlLink: 'https://evil.example/calendar' },
    { id: '3', start: { dateTime: '2026-12-28T09:00:00Z' }, htmlLink: 'javascript:alert(1)' },
    { id: '4', summary: 'Gone', status: 'cancelled', start: { date: '2026-12-24' } },
    { id: '5', summary: 'Home', eventType: 'workingLocation', start: { date: '2026-12-24' }, end: { date: '2026-12-25' } },
    { id: '6', summary: 'Broken', start: { dateTime: 'later' } }, null,
  ] });
  assert.deepEqual(events.map((e) => e.title), ['Dentist', 'Trip', 'Busy']);
  assert.equal(events[0].start, Date.parse('2026-12-28T17:00:00Z'));
  assert.equal(events[0].link, 'https://www.google.com/calendar/event?eid=x');
  assert.deepEqual([events[1].start, events[1].end, events[1].allDay, events[1].link], [at(24), at(27), true, null]);
  assert.deepEqual([events[2].end - events[2].start, events[2].link], [0, null]);
  assert.deepEqual([next, owner], ['p2', 'me@example.com']);
  assert.deepEqual(readEvents('nope'), { events: [], next: null, owner: null });
});

test('events land on every day they touch, all-day ones first', () => {
  const days = eventsByDay([
    ev({ id: 'late', start: at(24, 22), end: at(25, 1) }), ev({ id: 'midnight', start: at(24, 20), end: at(25) }),
    ev({ id: 'trip', start: at(24), end: at(27), allDay: true }), ev({ id: 'instant', start: at(26, 8), end: at(26, 8) }),
  ]);
  const ids = (d: number) => (days.get(dayKey(at(d))) ?? []).map((e) => e.id);
  assert.deepEqual([24, 25, 26, 27].map(ids), [['trip', 'midnight', 'late'], ['trip', 'late'], ['trip', 'instant'], []]);
});

test('an event left running for years does not fill the calendar for ever', () => {
  assert.equal(eventsByDay([ev({ end: new Date(2090, 0, 1).getTime() })]).size, 130);
});

test('times read naturally', () => {
  const late = ev({ start: at(24, 22), end: at(25, 1) });
  assert.equal(timeOn(late, at(24)), '10:00 pm');
  assert.equal(timeOn(late, at(25)), 'Until 1:00 am');
  assert.equal(timeOn(ev({ start: at(24, 22), end: at(26, 1) }), at(25)), 'All day');
  assert.equal(sayWhen(ev({})), 'Thu, Dec 24, 9:00 am to 10:00 am');
  assert.equal(sayWhen(late), 'Thu, Dec 24, 10:00 pm to Fri, Dec 25, 1:00 am');
  assert.equal(sayWhen(ev({ start: at(24), end: at(25), allDay: true })), 'Thu, Dec 24, all day');
  assert.equal(sayWhen(ev({ start: at(24), end: at(27), allDay: true })), 'Thu, Dec 24 to Sat, Dec 26');
});

test('a task from an event is due as it starts, or at 9 am', () => {
  assert.equal(eventDue(ev({})), at(24, 9));
  assert.equal(eventDue(ev({ start: at(24), end: at(25), allDay: true })), at(24, 9));
});

test('the demo events are all ahead', () => {
  const s = sampleEvents(at(24, 23));
  assert.ok(s.length >= 4 && s.every((e) => e.start >= at(25) && e.end > e.start));
});

test('an event longer than a week is long, a week off is not', () => {
  assert.equal(isLong(ev({ start: at(21), end: at(28), allDay: true })), false);
  assert.equal(isLong(ev({ start: at(21), end: at(29), allDay: true })), true);
  assert.equal(isLong(ev({})), false);
});

test('long events are listed once for the days on screen, first to finish first', () => {
  const stay = ev({ id: 'stay', start: new Date(2026, 7, 28).getTime(), end: new Date(2027, 1, 1).getTime(), allDay: true });
  const done = ev({ id: 'done', start: new Date(2026, 7, 28).getTime(), end: at(1), allDay: true });
  const soon = ev({ id: 'soon', start: at(26), end: new Date(2027, 0, 8).getTime(), allDay: true });
  assert.deepEqual(longEvents([stay, done, soon, ev({})], at(24), at(31)).map((e) => e.id), ['soon', 'stay']); // done ended at the midnight before Dec 1
  assert.deepEqual(longEvents([stay, done, soon], at(1), at(8)).map((e) => e.id), ['stay']);
  assert.equal(sayLong(stay, at(24)), 'Until Jan 31');
  assert.equal(sayLong(soon, at(24)), 'Dec 26 to Jan 7');
});

test('a link to an event opens in the account that was connected', () => {
  const link = 'https://www.google.com/calendar/event?eid=abc%3D';
  assert.equal(inAccount(link, null), link);
  const u = new URL(inAccount(link, 'me+cal@example.com'));
  assert.equal(u.searchParams.get('eid'), 'abc=');
  assert.equal(u.searchParams.get('authuser'), 'me+cal@example.com');
});

test('a task fills in a new Google event without losing any characters', () => {
  const u = new URL(addLink({ id: 't 1', title: ' Milk & eggs + 50% #1 ', due: Date.UTC(2026, 11, 31, 23, 45) }, null));
  assert.equal(u.hostname, 'calendar.google.com');
  assert.equal(u.searchParams.get('action'), 'TEMPLATE');
  assert.equal(u.searchParams.get('text'), 'Milk & eggs + 50% #1');
  assert.equal(u.searchParams.get('dates'), '20261231T234500Z/20270101T001500Z');
  assert.equal(u.searchParams.get('details'), 'From Plan & Figure: https://planandfigure.com/?task=t%201');
  assert.equal(u.searchParams.has('authuser'), false);
  assert.equal(new URL(addLink({ id: 'a', title: ' ', due: 0 }, 'me@example.com')).searchParams.get('authuser'), 'me@example.com');
});
