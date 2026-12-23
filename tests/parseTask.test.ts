import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTask, formatDue, splitTasks, commaPieces, isItemList } from '../src/lib/parseTask.ts';

const now = new Date(2026, 10, 25, 9, 30); // Wed Nov 25 2026, 9:30 am

test('plain text stays a plain task', () => {
  assert.deepEqual(parseTask('Buy oat milk', now), { title: 'Buy oat milk', due: null, tag: null, priority: 'normal' });
});

test('time today', () => {
  const p = parseTask('call mom 5pm', now);
  assert.equal(p.title, 'call mom');
  assert.equal(new Date(p.due!).getHours(), 17);
  assert.equal(new Date(p.due!).getDate(), 25);
});

test('a time already past rolls to tomorrow', () => {
  const p = parseTask('stretch 8am', now);
  assert.equal(new Date(p.due!).getDate(), 26);
});

test('tomorrow, tag and priority together', () => {
  const p = parseTask('Send invoice tomorrow at 2:30pm #Work !', now);
  assert.equal(p.title, 'Send invoice');
  assert.equal(p.tag, 'work');
  assert.equal(p.priority, 'high');
  const d = new Date(p.due!);
  assert.deepEqual([d.getDate(), d.getHours(), d.getMinutes()], [26, 14, 30]);
});

test('24 hour time and tonight', () => {
  assert.equal(new Date(parseTask('standup 14:15', now).due!).getHours(), 14);
  assert.equal(new Date(parseTask('read tonight', now).due!).getHours(), 20);
});

test('does not mistake numbers in the title for times', () => {
  const p = parseTask('Run 5 km', now);
  assert.equal(p.title, 'Run 5 km');
  assert.equal(p.due, null);
});

test('formatDue reads naturally', () => {
  assert.equal(formatDue(new Date(2026, 10, 25, 17, 0).getTime(), now), 'Today 5:00 pm');
  assert.equal(formatDue(new Date(2026, 10, 26, 9, 0).getTime(), now), 'Tomorrow 9:00 am');
  assert.equal(formatDue(new Date(2026, 10, 27, 10, 0).getTime(), now), 'Fri 10:00 am');
});

test('splitTasks breaks sentences, lines and semicolons into separate tasks', () => {
  assert.deepEqual(splitTasks('Buy stamps. Call the bank tomorrow. Water plants'), ['Buy stamps', 'Call the bank tomorrow', 'Water plants']);
  assert.deepEqual(splitTasks('milk\neggs\n\n- bread\n2. jam'), ['milk', 'eggs', 'bread', 'jam']);
  assert.deepEqual(splitTasks('Email Sam; book flights! Pay rent?  Done'), ['Email Sam', 'book flights', 'Pay rent', 'Done']);
});

test('splitTasks keeps one task together when it should', () => {
  assert.deepEqual(splitTasks('Call mom, ask about Sunday'), ['Call mom, ask about Sunday']);
  assert.deepEqual(splitTasks('See Dr. Lee at 5pm'), ['See Dr. Lee at 5pm']);
  assert.deepEqual(splitTasks('Run 5.5 km'), ['Run 5.5 km']);
  assert.deepEqual(splitTasks('Pick up J. from school'), ['Pick up J. from school']);
  assert.deepEqual(splitTasks('Water plants.'), ['Water plants']);
  assert.deepEqual(splitTasks('   '), []);
});

test('commas stay in one task, and commaPieces says what breaking it up would make', () => {
  for (const t of ['milk, eggs, and bread', 'Lettuce, tomato, yogurt', 'Call mom, ask about Sunday']) assert.deepEqual(splitTasks(t), [t]);
  assert.deepEqual(commaPieces('milk, eggs, and bread'), ['milk', 'eggs', 'bread']);
  assert.deepEqual(commaPieces('Call mom, ask about Sunday'), ['Call mom', 'ask about Sunday']);
  assert.deepEqual(commaPieces('Buy stamps. Get milk, eggs'), ['Buy stamps', 'Get milk', 'eggs']);
  for (const t of ['', 'Buy milk', 'Buy milk,', 'Pay $1,250.50', 'Party December 31, 2027']) assert.deepEqual(commaPieces(t), [], t);
});

test('links come through whole', () => {
  const link = 'https://example.com/a,b;c?d=5pm&day=12/31#home';
  assert.deepEqual(splitTasks(`Read ${link}; call mom`), [`Read ${link}`, 'call mom']);
  assert.deepEqual(commaPieces(`Read ${link}, call mom`), [`Read ${link}`, 'call mom']);
  const p = parseTask(`Read ${link} tomorrow`, now);
  assert.equal(p.title, `Read ${link}`);
  assert.equal(new Date(p.due!).getDate(), 26);
  assert.equal(p.tag, null);
});

test('item lists are recognised by name', () => {
  for (const n of ['Groceries', 'Groceries copy', 'Shopping', 'Costco shop', 'Beach packing', 'Art supplies', 'Gift ideas']) assert.equal(isItemList(n), true, n);
  for (const n of ['Tasks', 'Work', 'Bio 201', 'Workshop prep']) assert.equal(isItemList(n), false, n);
});

test('weekdays: the next one coming, "next", same-day rules, and words that only look like days', () => {
  const tue = new Date(2026, 11, 1, 10, 25); // Tue Dec 1, 10:25 am
  const at = (s: string) => { const p = parseTask(s, tue); return { title: p.title, due: p.due && new Date(p.due).toString().slice(0, 21) }; };
  assert.deepEqual(at('Call the dentist about the appointment on Friday at 10am'), { title: 'Call the dentist about the appointment', due: 'Fri Dec 04 2026 10:00' });
  assert.deepEqual(at('gym fri'), { title: 'gym', due: 'Fri Dec 04 2026 09:00' });
  assert.deepEqual(at('team lunch Monday 12pm'), { title: 'team lunch', due: 'Mon Dec 07 2026 12:00' });
  assert.equal(at('standup tuesday 3pm').due, 'Tue Dec 01 2026 15:00'); // later today
  assert.equal(at('standup tuesday 9am').due, 'Tue Dec 08 2026 09:00'); // already past → next week
  assert.equal(at('review next tuesday').due, 'Tue Dec 08 2026 09:00');
  assert.equal(at('pay rent next friday').due, 'Fri Dec 04 2026 09:00');
  assert.equal(at('brunch on sat').due, 'Sat Dec 05 2026 09:00');
  assert.deepEqual(at('buy sun cream'), { title: 'buy sun cream', due: null });
  assert.deepEqual(at('the cat sat on the mat'), { title: 'the cat sat on the mat', due: null });
  assert.equal(at('call mom tomorrow friday').due, 'Wed Dec 02 2026 09:00'); // "tomorrow" wins
  assert.equal(at('Fri. 5pm drinks').title, 'drinks');
});

test('QA: afternoon times, "today" late in the day, dates, and words that only look like dates', () => {
  const tue3pm = new Date(2026, 11, 1, 15, 0); // Tue Dec 1, 3:00 pm
  const at = (s: string) => { const p = parseTask(s, tue3pm); return { title: p.title, due: p.due && new Date(p.due).toString().slice(0, 21) }; };
  assert.equal(at('pick up kids at 3:30').due, 'Tue Dec 01 2026 15:30');
  assert.equal(at('pick up kids 3:30 tomorrow').due, 'Wed Dec 02 2026 15:30');
  assert.equal(at('take meds 8:00').due, 'Wed Dec 02 2026 08:00');
  assert.equal(at('alarm 07:30').due, 'Wed Dec 02 2026 07:30');
  assert.equal(at('call mom today').due, 'Tue Dec 01 2026 16:00'); // not 9 am, already overdue
  assert.deepEqual(at('Dentist Dec 31 5pm'), { title: 'Dentist', due: 'Thu Dec 31 2026 17:00' });
  assert.deepEqual(at('rent due on 1/2'), { title: 'rent due', due: 'Sat Jan 02 2027 09:00' }); // already past → next year
  assert.equal(at('party 4th July').due, 'Sun Jul 04 2027 09:00');
  assert.equal(at('pay Feb 30').due, null); // not a real date
  assert.deepEqual(at("prep for tomorrow's meeting"), { title: "prep for tomorrow's meeting", due: null });
  assert.deepEqual(at('email tom@tomorrow.com'), { title: 'email tom@tomorrow.com', due: null });
  assert.deepEqual(at("c'mon finish it"), { title: "c'mon finish it", due: null });
});

test('QA: numbers with commas stay whole; a lone "!" is priority, not a sentence end', () => {
  assert.deepEqual(commaPieces('buy 2,000 sheets, pay $1,250.50 rent'), ['buy 2,000 sheets', 'pay $1,250.50 rent']);
  assert.deepEqual(commaPieces('tomatoes, 1,5 kg'), ['tomatoes', '1,5 kg']);
  assert.deepEqual(commaPieces('milk,eggs, bread'), ['milk', 'eggs', 'bread']);
  assert.deepEqual(splitTasks('! call bank'), ['! call bank']);
  assert.deepEqual(splitTasks('Call mom ! tomorrow 5pm'), ['Call mom ! tomorrow 5pm']);
  assert.equal(parseTask('! call bank').priority, 'high');
});

test('a date after "about", "from" or "last" is the topic, not the due date', () => {
  for (const s of ['Ask about Friday', 'Talk about tomorrow', 'Ask about Dec 31', 'Notes from Monday', 'Recap last Friday', 'Follow up re 12/3'])
    assert.deepEqual(parseTask(s, now), { title: s, due: null, tag: null, priority: 'normal' }, s);
});

test('a topic date still allows a time and tag', () => {
  const p = parseTask('Ask about Friday 3pm #work', now);
  assert.equal(p.title, 'Ask about Friday');
  assert.equal(p.tag, 'work');
  assert.equal(new Date(p.due!).getHours(), 15);
});

test('a word left hanging by the date is dropped', () => {
  const p = parseTask('Book table for Friday 7pm', now);
  assert.equal(p.title, 'Book table');
  assert.equal(new Date(p.due!).getDay(), 5);
  assert.equal(parseTask('Report due tomorrow', now).title, 'Report');
});

test('a trailing "on" or "for" stays when no date was read', () => {
  assert.equal(parseTask('Turn the lights on', now).title, 'Turn the lights on');
  assert.equal(parseTask('Something to wait for', now).title, 'Something to wait for');
});

test('fractions are not dates, and a plain number after # is not a tag', () => {
  const now = new Date(2026, 11, 21, 13, 0);
  const half = parseTask('Review 1/2 of the doc', now);
  assert.equal(half.title, 'Review 1/2 of the doc');
  assert.equal(half.due, null);
  assert.equal(parseTask('Buy 3/4 cup flour', now).due, null);
  assert.equal(new Date(parseTask('Dentist 1/2', now).due!).getMonth(), 0);
  const bug = parseTask('Fix bug #12', now);
  assert.equal(bug.title, 'Fix bug #12');
  assert.equal(bug.tag, null);
  assert.equal(parseTask('Plan trip #2027goals', now).tag, '2027goals');
});
