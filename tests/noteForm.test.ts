import test from 'node:test';
import assert from 'node:assert/strict';
import { payLink } from '../src/lib/payWays.ts';
import { readTax, STATE_AVERAGE } from '../src/lib/salesTax.ts';
import { readFormat } from '../src/lib/noteFormat.ts';
import {
  otherPrice, PLAN, setRate, tripTotal, fillFromPage, addDay, addLine, formStyle, formText, insertDay, insertLine, isBad, KINDS, lineCount, MAX_LINES, money, newForm, parseAmount, readForm, removeDay, removeLine, setAbout, setCell, setNotes, flipSplit, setPay, share, SPLIT, splitBy, splitHow, SPLITS, TEMPLATES, totals, withText,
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
  const f = make('home', ['2400', ''], [[['x', 'Rent', 'Jan 1', '1450'], ['', 'Power', '', '85'], ['x', '', '', '']]]);
  assert.deepEqual([totals(f)!.value, pair(f, 'Paid'), pair(f, 'All bills'), totals(f)!.hint], ['$85', '$1,450', '$1,535', '$865 left after bills']);
  assert.equal(totals({ ...f, a: ['1500', ''] })!.hint, '$35 short this month');
  // savings aren't a bill, but they do come out of what's left
  const g = { ...f, a: ['2400', '300'] };
  assert.deepEqual([totals(g)!.value, pair(g, 'All bills'), pair(g, 'Savings'), totals(g)!.hint], ['$85', '$1,535', '$300', '$565 left after bills and savings']);
  assert.equal(totals({ ...f, a: ['1600', '100'] })!.hint, '$35 short this month');
  assert.equal(totals({ ...f, a: ['1600', '100'] })!.over, true);
  assert.match(formText(g), /^Income: 2400\nSavings: 300$/m);
  assert.equal(totals(make('home', ['', ''], [[]]))!.bar, 0);
  const old = withText(make('home', ['2400', ''], [[['', 'Rent', '', '10']]]));
  assert.deepEqual(readForm({ ...old.form, a: ['2400'] }, old.body)!.a, ['2400', ''], 'one saved before savings still opens');
});

const bill = (total: string, tax: string, tip: string, rows: string[][], how = '') => make('split', [total, tax, tip, how, '', '', ''], [rows]);

test('split a bill: tax and tip follow what each person had', () => {
  const f = bill('104', '10', '20', [['Me', '34'], ['Sam', '28'], ['Jo', '42']]);
  assert.deepEqual(totals(f)!.pairs, [['Me', '$44.20'], ['Sam', '$36.40'], ['Jo', '$54.60'], ['Total', '$104'], ['Sales tax (10%)', '$10.40'], ['Tip (20%)', '$20.80'], ['Whole bill', '$135.20']]);
  assert.equal(totals(f)!.hint, '');
  assert.equal(pair(bill('', '10', '', [['Me', '10'], ['', '']]), 'Whole bill'), '$11', 'without a total, the items are added up');
  const some = totals(bill('100', '10', '', [['Me', '40']]))!;
  assert.deepEqual([some.pairs[0], some.hint], [['Me', '$44'], "$60 of the total isn't anyone's yet."]);
  const more = totals(bill('50', '', '', [['Me', '40'], ['Sam', '20']]))!;
  assert.deepEqual([more.over, more.hint], [true, 'Their items come to $10 more than the total.']);
  const start = totals(newForm('split').form)!;
  assert.deepEqual([start.label, start.value, start.hint], ['Whole bill', '$0', 'Type the total to begin.']);
  assert.equal(newForm('split').body, '- Me');
  assert.equal(newForm('split').form.a[SPLIT.tax], '7.53');
});

test('common splits fill in the amounts, follow the total and turn around', () => {
  const had = (f: NoteForm) => f.g[0].map((r) => r[1]);
  const f = bill('100', '10', '20', [['Me', ''], ['Sam', '']]);
  assert.deepEqual([had(splitBy(f, '50')), had(splitBy(f, '60')), had(splitBy(f, '70'))], [['50', '50'], ['60', '40'], ['70', '30']]);
  let g = flipSplit(splitBy(f, '70'));
  assert.deepEqual(had(g), ['30', '70']);
  g = setAbout(g, SPLIT.total, '200');
  assert.deepEqual(had(g), ['60', '140'], 'a new total keeps the split');
  assert.deepEqual(had(addLine(splitBy(f, '60'), 0)), ['60', '20', '20']);
  assert.deepEqual(had(addLine(splitBy(f, '50'), 0)), ['33.34', '33.33', '33.33']);
  assert.deepEqual(had(flipSplit(flipSplit(splitBy(f, '60')))), ['60', '40']);
  const own = setCell(splitBy(f, '60'), 0, 1, 1, '45');
  assert.equal(splitHow(own), null, 'typing an amount ends the split');
  assert.deepEqual(had(flipSplit(own)), ['45', '60']);
  assert.equal(splitBy(bill('', '', '', [['Me', '30'], ['Sam', '10']]), '50').a[SPLIT.total], '40', 'no total yet');
  assert.deepEqual(had(splitBy(bill('80', '', '', []), '50')), ['40', '40']);
});

test('just tip: one person has the bill and tax, the others the tip', () => {
  const f = splitBy(bill('100', '10', '20', [['Me', ''], ['Sam', '']]), 'tip');
  assert.deepEqual(totals(f)!.pairs.slice(0, 2), [['Me', '$110'], ['Sam', '$20']]);
  assert.deepEqual(totals(flipSplit(f))!.pairs.slice(0, 2), [['Me', '$20'], ['Sam', '$110']]);
  assert.deepEqual(totals(addLine(f, 0))!.pairs.slice(0, 3), [['Me', '$110'], ['Sam', '$10'], ['Person 3', '$10']]);
});

test('every split adds up to the whole bill, to the cent', () => {
  let seed = 11;
  const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const c = (v: string) => Math.round(parseAmount(v)! * 100);
  for (let i = 0; i < 2000; i++) {
    let f = bill(String((1 + rnd(90000)) / 100), String(rnd(1200) / 100), String(rnd(30)), Array.from({ length: 1 + rnd(6) }, (_, k) => [`P${k}`, '']));
    f = splitBy(f, SPLITS[rnd(4)][0]);
    if (rnd(2)) f = flipSplit(f);
    const t = totals(f)!;
    const people = t.pairs.slice(0, f.g[0].length).reduce((s, p) => s + c(p[1]), 0);
    assert.equal(people, c(t.pairs.at(-1)![1]), JSON.stringify(f));
    assert.equal(t.hint, '');
  }
});

test('a split bill says how to pay, with a link where there is one', () => {
  let f = setPay(bill('10', '', '', [['Me', '10', '']]), 'venmo');
  f = { ...f, a: f.a.map((v, i) => (i === SPLIT.to ? '@sam-lee' : v)) };
  assert.match(formText(f), /\nPay with Venmo: @sam-lee\nhttps:\/\/venmo\.com\/u\/sam-lee\n/);
  assert.doesNotMatch(formText(setPay(f, 'cash')), /sam-lee/, 'a username stays with its app');
  const phone = setPay({ ...f, a: ['10', '', '', '', '', 'zelle', '555 0100'] }, 'applecash');
  assert.equal(phone.a[SPLIT.to], '555 0100');
  const saved = withText(f);
  assert.deepEqual(readForm(JSON.parse(JSON.stringify(saved.form)), saved.body), saved.form);
});

test('payment links are only made from real usernames and numbers', () => {
  assert.equal(payLink('venmo', 'https://venmo.com/u/sam-lee?x=1'), 'https://venmo.com/u/sam-lee');
  assert.equal(payLink('paypal', 'paypal.me/samlee'), 'https://paypal.me/samlee');
  assert.equal(payLink('applecash', '(619) 555-0100'), 'sms:6195550100');
  for (const [id, v] of [['venmo', 'a b'], ['venmo', ''], ['venmo', 'x/../y'], ['paypal', 'sam lee'], ['paypal', 'javascript:alert(1)'], ['zelle', '6195550100'], ['applepay', 'sam@example.com'], ['iou', 'Sam'], ['nope', 'sam']]) assert.equal(payLink(id, v), null, `${id} ${v}`);
});

test('local sales tax: exact in California, the state average elsewhere, nothing abroad', () => {
  assert.deepEqual(readTax({ state: 'CA', rate: 8.75, city: 'Sacramento' }), { rate: '8.75', place: 'Sacramento, CA' });
  assert.deepEqual(readTax({ state: 'CO' }), { rate: '7.89', place: 'Colorado average' });
  assert.deepEqual(readTax({ state: 'OR' }), { rate: '0', place: 'Oregon average' });
  for (const bad of [null, {}, { state: null }, { state: 'PR' }, { state: 'constructor' }, 'CA']) assert.equal(readTax(bad), null);
  assert.equal(readTax({ state: 'CA', rate: 999 })!.place, 'California average');
  assert.equal(Object.keys(STATE_AVERAGE).length, 51);
});

test('something that is not an amount counts as nothing, and stays in the text', () => {
  const f = make('basic', [''], [[['', 'Taxi', 'ask Sam'], ['', 'Lunch', '12']]]);
  assert.equal(totals(f)!.value, '$12');
  assert.match(formText(f), /- Taxi: ask Sam/);
});

test('the text reads well and starts with the totals', () => {
  assert.equal(formText(make('home', ['', ''], [[['x', 'Rent', 'Jan 1', '1450'], ['', 'Water', '', ''], ['', '', '', '']]], 'Call the landlord')),
    'Still to pay: $0\nPaid: $1,450\nAll bills: $1,450\n\n- [x] Rent, due Jan 1: $1,450\n- [ ] Water\n\nCall the landlord');
  assert.equal(formText(make('itinerary', ['Coast', ''], [[['9:30 am', 'Train', 'Seat 14'], ['', 'Walk', '']], [['', '', '']], [['', '', 'Pack'], ['8 pm', '', '']]])),
    'Where: Coast\n\nDay 1\n- 9:30 am: Train (Seat 14)\n- Walk\n\nDay 3\n- Pack\n- 8 pm');
  assert.equal(formText(make('trip', ['', ''], [[['Food', '20', '']]])), 'Spent so far: $0\nPlanned: $20\nSpent: $0\n\n- Food: planned $20');
  assert.equal(formText(bill('', '', '', [['Me', '10']])), 'Each person pays\nMe: $10\nTotal: $10\nWhole bill: $10\n\n- Me: had $10');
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
  assert.deepEqual([got.a, got.g, got.notes], [['', ''], [[['x', '', 'Jan 1', ''], ['', '', '', ''], ['', 'ok', '', '1']]], '']);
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
    const full = make(k, TEMPLATES[k].about.map(() => 'W'.repeat(200)), [Array.from({ length: MAX_LINES }, () => TEMPLATES[k].cols.map((c) => (c.check ? 'x' : 'W'.repeat(c.max ?? 200))))], 'n'.repeat(5000));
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

test('a trip cost can be in another currency, with its rate kept beside it', () => {
  let f = newForm('itinerary').form;
  f = setCell(setCell(setCell(f, 0, 0, PLAN.plan, 'Boat'), 0, 0, PLAN.cost, '59'), 0, 0, PLAN.cur, 'EUR');
  assert.equal(tripTotal(f), '€59', 'named until there is a rate, not dropped');
  f = setRate(setCell(setCell(addLine(f, 0), 0, 1, PLAN.plan, 'Spa'), 0, 1, PLAN.cost, '80'), 'EUR', 1.2, '2026-12-31');
  assert.equal(tripTotal(f), '$150.80');
  const saved = withText(f);
  assert.match(saved.body, /- Boat, €59 \(about \$70\.80\)\n- Spa, \$80/);
  assert.deepEqual(readForm(JSON.parse(JSON.stringify(saved.form)), saved.body), saved.form);
  assert.deepEqual(setRate(setCell(f, 0, 0, PLAN.cur, 'THB'), 'THB', 0.03, '2026-12-31').fx, { THB: [0.03, '2026-12-31'] });
});

test('what a page says fills empty boxes and never replaces typed ones', () => {
  const l = 'https://tours.co/boat';
  const seen = { l, n: 'Boat trip with lunch', i: '', a: 'Altea Marina', c: '59', u: 'EUR', w: 'Adults' };
  const at = (plan: string, cost: string) => fillFromPage(setCell(setCell(setCell(newForm('itinerary').form, 0, 0, PLAN.link, l), 0, 0, PLAN.plan, plan), 0, 0, PLAN.cost, cost), seen);
  assert.deepEqual(at('', '').g[0][0], ['', 'Boat trip with lunch', 'Altea Marina', '59', l, '', 'EUR']);
  const mine = at('Boat tour', '48');
  assert.deepEqual(mine.g[0][0], ['', 'Boat tour', 'Altea Marina', '48', l, '', '']);
  assert.equal(otherPrice(mine.g[0][0], seen), true);
  const saved = withText(mine);
  assert.deepEqual(readForm(saved.form, saved.body)!.seen, [seen]);
});
