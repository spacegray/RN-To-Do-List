import test from 'node:test';
import assert from 'node:assert/strict';
import { readFormat } from '../src/lib/noteFormat.ts';
import {
  addDay, addLine, formStyle, formText, insertDay, insertLine, isBad, KINDS, lineCount, MAX_LINES, money, newForm, parseAmount, readForm, removeDay, removeLine, setAbout, setCell, setNotes, share, TEMPLATES, totals, withText,
  type Kind, type NoteForm,
} from '../src/lib/noteForm.ts';

const make = (k: Kind, a: string[], g: string[][][], notes = ''): NoteForm => ({ v: 1, h: '', k, a, g, notes });
const pair = (f: NoteForm, name: string) => totals(f)!.pairs.find((p) => p[0] === name)?.[1];

test('amounts are read however they are typed', () => {
  const cases: [string, number | null][] = [
    ['12', 12], ['12.5', 12.5], ['.5', 0.5], ['5.', 5], [' $1,250.50 ', 1250.5], ['1.250,50', 1250.5], ['12,5', 12.5], ['1,250', 1250], ['1,234,567', 1234567],
    ['1.234.567', 1234567], ['45 €', 45], ['20%', 20], ['-20', -20], ['−20', -20], ['0', 0], ["1'250", 1250],
    ['', null], ['abc', null], ['12abc', null], ['1e5', null], ['.', null], ['-', null], ['1,2,3', null], ['1.2.3', null], ['1,25.5', null], ['1.5,2.5', null], ['99999999999', null], ['Infinity', null], ['5-3', null],
  ];
  for (const [typed, want] of cases) assert.equal(parseAmount(typed), want, JSON.stringify(typed));
  assert.equal(isBad(''), false);
  assert.equal(isBad('  '), false);
  assert.equal(isBad('ten'), true);
});

test('money shows cents only when there are some', () => {
  assert.deepEqual([0, 100, 105, 144500, -2050, 123456789].map(money), ['$0', '$1', '$1.05', '$1,445', '-$20.50', '$1,234,567.89']);
});

test('cents add up exactly', () => {
  assert.equal(totals(make('basic', [''], [[['', 'a', '0.1'], ['', 'b', '0.2'], ['', 'c', '1.005']]]))!.value, '$1.31');
  assert.equal(totals(make('basic', [''], [Array.from({ length: 100 }, () => ['', 'x', '0.07'])]))!.value, '$7');
});

test('shares always add up to the whole', () => {
  assert.deepEqual(share(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(share(5, [0, 0]), [3, 2]);
  assert.deepEqual(share(0, [3, 4]), [0, 0]);
  assert.deepEqual(share(10, []), []);
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 2000; i++) {
    const parts = Array.from({ length: 1 + rnd(12) }, () => rnd(20000));
    const total = rnd(500000);
    const got = share(total, parts);
    assert.equal(got.reduce((s, n) => s + n, 0), total);
    const all = parts.reduce((s, n) => s + n, 0);
    if (all) got.forEach((n, k) => assert.ok(Math.abs(n - (total * parts[k]) / all) < 1.000001, 'nobody is off by more than a cent'));
  }
});

test('trip budget: left, over, per day and without a budget', () => {
  const rows = [['Flights', '420', '398'], ['Stay', '610', '610'], ['Food', '225', '64'], ['Bus', '90', ''], ['Fun', '100', '']];
  const t = totals(make('trip', ['1500', '5'], [rows]))!;
  assert.deepEqual([t.label, t.value, t.over, t.pairs, t.hint], ['Left to spend', '$428', false, [['Planned', '$1,445'], ['Spent', '$1,072']], 'Planned per day: $289']);
  assert.ok(Math.abs(t.bar! - 1072 / 1500) < 1e-9);
  const over = totals(make('trip', ['1000', ''], [rows]))!;
  assert.deepEqual([over.label, over.value, over.over, over.bar, over.hint], ['Over budget by', '$72', true, 1, '']);
  const free = totals(make('trip', ['', '0'], [rows]))!;
  assert.deepEqual([free.label, free.value, free.bar, free.hint], ['Spent so far', '$1,072', null, '']);
});

test('basic expenses: with and without a limit, and refunds', () => {
  const rows = [['Dec 19', 'Groceries', '62.40'], ['Dec 20', 'Phone', '45'], ['', 'Refund', '-7.40']];
  assert.deepEqual([totals(make('basic', ['80'], [rows]))!.value, totals(make('basic', ['80'], [rows]))!.hint], ['$100', '$20 over your $80 limit']);
  assert.equal(totals(make('basic', ['400'], [rows]))!.hint, '$300 left of $400');
  assert.equal(totals(make('basic', [''], [rows]))!.bar, null);
});

test('home expenses: ticked bills count as paid', () => {
  const f = make('home', ['2400'], [[['x', 'Rent', 'Jan 1', '1450'], ['', 'Power', '', '85'], ['x', '', '', '']]]);
  assert.deepEqual([totals(f)!.value, pair(f, 'Paid'), pair(f, 'All bills'), totals(f)!.hint], ['$85', '$1,450', '$1,535', '$865 left after bills']);
  assert.equal(totals({ ...f, a: ['1500'] })!.hint, '$35 short this month');
  assert.equal(totals(make('home', [''], [[]]))!.bar, 0);
});

test('split a bill: tax and tip follow what each person had', () => {
  const f = make('split', ['9.60', '20'], [[['Me', '34'], ['Sam', '28'], ['Jo', '42']]]);
  assert.deepEqual(totals(f)!.pairs, [['Me', '$43.94'], ['Sam', '$36.18'], ['Jo', '$54.28'], ['Whole bill', '$134.40']]);
  assert.match(totals(f)!.hint, /Tip: \$20\.80/);
  assert.deepEqual(totals(make('split', ['', ''], [[['A', '10'], ['', ''], ['', '5']]]))!.pairs, [['A', '$10'], ['Someone', '$5'], ['Whole bill', '$15']]);
  assert.deepEqual(totals(make('split', ['', ''], [[]]))!.value, '$0');
});

test('something that is not an amount counts as nothing, and stays in the text', () => {
  const f = make('basic', [''], [[['', 'Taxi', 'ask Sam'], ['', 'Lunch', '12']]]);
  assert.equal(totals(f)!.value, '$12');
  assert.match(formText(f), /- Taxi: ask Sam/);
});

test('the text reads well and starts with the totals', () => {
  assert.equal(formText(make('home', [''], [[['x', 'Rent', 'Jan 1', '1450'], ['', 'Water', '', ''], ['', '', '', '']]], 'Call the landlord')),
    'Still to pay: $0\nPaid: $1,450\nAll bills: $1,450\n\n- [x] Rent, due Jan 1: $1,450\n- [ ] Water\n\nCall the landlord');
  assert.equal(formText(make('itinerary', ['Coast', ''], [[['9:30 am', 'Train', 'Seat 14'], ['', 'Walk', '']], [['', '', '']], [['', '', 'Pack'], ['8 pm', '', '']]])),
    'Where: Coast\n\nDay 1\n- 9:30 am: Train (Seat 14)\n- Walk\n\nDay 3\n- Pack\n- 8 pm');
  assert.equal(formText(make('trip', ['', ''], [[['Food', '20', '']]])), 'Spent so far: $0\nPlanned: $20\nSpent: $0\n\n- Food: planned $20');
  assert.equal(formText(make('split', ['', ''], [[['Me', '10']]])), 'Each person pays\nMe: $10\nWhole bill: $10\n\n- Me: had $10');
});

test('every template starts, saves and reads back the same', () => {
  for (const k of KINDS) {
    const { form, body } = newForm(k);
    assert.deepEqual(readForm(JSON.parse(JSON.stringify(form)), body), form, k);
    assert.equal(form.g[0][0].length, TEMPLATES[k].cols.length);
    assert.ok(TEMPLATES[k].title(new Date(2026, 11, 23)));
    if (form.a.length) {
      const next = withText(setNotes(setCell(setAbout(form, 0, 'abc'), 0, 0, 1, 'héllo 🎉'), 'two\nlines'));
      assert.deepEqual(readForm(next.form, next.body), next.form, k);
      assert.notEqual(next.form.h, form.h);
    }
  }
  assert.equal(TEMPLATES.basic.title(new Date(2026, 11, 23)), 'December expenses');
});

test('new forms do not share lines', () => {
  const a = newForm('trip').form;
  setCell(a, 0, 0, 0, 'Changed');
  a.g[0][0][0] = 'Changed';
  assert.equal(newForm('trip').form.g[0][0][0], 'Flights');
});

test('boxes that do not match the text are ignored', () => {
  const { form, body } = newForm('trip');
  assert.equal(readForm(form, `${body}!`), null);
  for (const bad of [null, undefined, 'x', [], {}, { ...form, v: 2 }, { ...form, k: 'nope' }, { ...form, k: 'constructor' }, { ...form, h: 1 }]) assert.equal(readForm(bad, body), null);
});

test('damaged boxes are repaired to the right shape', () => {
  const { form, body } = newForm('home');
  const got = readForm({ ...form, a: null, g: [[[true, 5, 'Jan 1'], 'no', ['', 'ok', '', '1', 'extra']], [['x']]], notes: 7 }, body)!;
  assert.deepEqual([got.a, got.g, got.notes], [[''], [[['x', '', 'Jan 1', ''], ['', '', '', ''], ['', 'ok', '', '1']]], '']);
  assert.deepEqual(readForm({ ...form, g: 'x' }, body)!.g, [[]]);
});

test('adding and removing lines and days', () => {
  let f = newForm('itinerary').form;
  f = addDay(addLine(f, 0));
  assert.deepEqual(f.g.map((d) => d.length), [2, 1]);
  assert.deepEqual(removeDay(f, 0).g.map((d) => d.length), [1]);
  assert.equal(removeDay(removeDay(f, 0), 0).g.length, 1, 'the last day stays');
  assert.deepEqual(removeLine(f, 0, 1).g.map((d) => d.length), [1, 1]);
  for (let i = 0; i < 150; i++) f = i % 2 ? addDay(f) : addLine(f, 0);
  assert.equal(lineCount(f), MAX_LINES);
  const trip = newForm('trip').form;
  assert.equal(addDay(trip), trip, 'only an itinerary has days');
});

test('typed text stays within what can be saved', () => {
  let f = newForm('basic').form;
  f = setCell(f, 0, 0, 1, `a\nb\u0000c${'x'.repeat(500)}`);
  assert.equal(f.g[0][0][1].length, 200);
  assert.ok(f.g[0][0][1].startsWith('a b c'));
  f = setCell(f, 0, 0, 1, `${'x'.repeat(199)}🎉`);
  assert.equal(f.g[0][0][1], 'x'.repeat(199), 'no half emoji');
  assert.equal(setNotes(f, 'a\r\nb').notes, 'a\nb');
  for (const k of KINDS) {
    const full = make(k, TEMPLATES[k].about.map(() => 'W'.repeat(200)), [Array.from({ length: MAX_LINES }, () => TEMPLATES[k].cols.map((c) => (c.check ? 'x' : 'W'.repeat(200))))], 'n'.repeat(5000));
    assert.ok(formText(full).length < 100000, `${k} fits in a synced note`);
  }
});

test('undoing a removal puts lines and days back', () => {
  let f = withText(setCell(newForm('trip').form, 0, 1, 1, '610')).form;
  const row = f.g[0][1];
  assert.deepEqual(insertLine(removeLine(f, 0, 1), 0, 1, row), f);
  assert.deepEqual(insertLine(removeLine(f, 0, 1), 9, 99, row).g[0].at(-1), row, 'its place may be gone');
  f = addDay(setCell(newForm('itinerary').form, 0, 0, 1, 'Train'));
  assert.deepEqual(insertDay(removeDay(f, 0), 0, f.g[0]), f);
});

test('exports make the totals and the days stand out', () => {
  const trip = withText(setCell(newForm('trip').form, 0, 0, 1, '20'));
  assert.deepEqual(formStyle(trip.form, trip.body)!.lines.map((l) => l.n), [0]);
  const plan = withText(setCell(addDay(setCell(newForm('itinerary').form, 0, 0, 1, 'Train')), 1, 0, 1, 'Walk'));
  const style = formStyle(plan.form, plan.body);
  assert.deepEqual(style!.lines.map((l) => plan.body.split('\n')[l.n]), ['Day 1', 'Day 2']);
  assert.deepEqual(readFormat(style, plan.body), style, 'and it is valid formatting');
  const empty = newForm('basic');
  assert.equal(formStyle(empty.form, empty.body), null);
});
