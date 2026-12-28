import test from 'node:test';
import assert from 'node:assert/strict';
import { addPerson, alone, going, MAX_PEOPLE, newTravel, readWho, removePerson, setMode, setPerson, setTravel, travelText, whoLines, type Who } from '../src/lib/travelers.ts';
import { addDay, billFrom, costsOf, costSum, EMAIL, flipSplit, formText, INCLUDED, linkOf, linkTooLong, MAX_LINES, newForm, payers, PLAN, readForm, setCell, setWho, SPLIT, splitHow, TEMPLATES, totals, withText, type NoteForm } from '../src/lib/noteForm.ts';
import { arrange, movePhoto, photosWithDay, photosWithoutDay, readPhotos, type Photo, type Spot } from '../src/lib/photos.ts';

const flight = { ...newTravel(), no: '214', way: 'San Diego to San José', at: 'Feb 20, 8:15 am', code: 'QX7PLM' };
const group = (): Who => setPerson(setPerson(setPerson(addPerson(setMode(alone(), 'group')), 0, 'n', 'Jordan'), 1, 'n', 'Riley'), 1, 'e', 'riley@example.com');
const trip = (): NoteForm => {
  let f = setWho(newForm('itinerary').form, setTravel(group(), [0, 1], flight));
  f = setCell(setCell(setCell(f, 0, 0, PLAN.plan, 'Park walk'), 0, 0, PLAN.cost, '30'), 0, 0, PLAN.link, 'https://example.com/park');
  return setCell(setCell(addDay(f), 1, 0, PLAN.plan, 'Boat'), 1, 0, PLAN.cost, '$70.01');
};

test('one, two or a group: nobody is lost when it changes', () => {
  assert.equal(going(alone()).length, 1);
  assert.equal(setMode(alone(), 'two').p.length, 2);
  const g = group();
  assert.deepEqual([going(g).length, going(setMode(g, 'two')).length, going(setMode(g, 'me')).length], [3, 2, 1]);
  assert.deepEqual(setMode(setMode(g, 'me'), 'group'), g);
  assert.equal(removePerson(g, 0), g, 'the owner stays');
  let many = g;
  for (let i = 0; i < 40; i++) many = addPerson(many);
  assert.equal(many.p.length, MAX_PEOPLE);
});

test('the same travel can go to several people', () => {
  const g = setTravel(group(), [0, 2], flight);
  assert.deepEqual(g.p.map((p) => p.t?.no), ['214', undefined, '214']);
});

test('travel reads well, and private details stay out of the text', () => {
  assert.equal(travelText(flight), 'Flight 214, San Diego to San José, Feb 20, 8:15 am');
  assert.equal(travelText({ ...newTravel(), w: 'Train', no: 'Coast line' }), 'Coast line (train)');
  assert.equal(travelText({ ...newTravel(), w: 'Car' }), 'Car');
  const text = formText(trip());
  assert.match(text, /^Who's going: Jordan, Riley, Traveler 3\n- Jordan: Flight 214/m);
  assert.doesNotMatch(text, /QX7PLM|riley@/);
  assert.deepEqual(whoLines(alone()), []);
  const bill = billFrom('Trip', payers(trip()), []);
  assert.doesNotMatch(formText(bill), /riley@/);
});

test('an itinerary with people, costs and links saves and reads back the same', () => {
  const { form, body } = withText(trip());
  assert.deepEqual(readForm(JSON.parse(JSON.stringify(form)), body), form);
  assert.match(body, /- Park walk, \$30 https:\/\/example\.com\/park\n/);
  assert.match(body, /Costs so far: \$100\.01$/);
  assert.equal(readWho({ m: 'nope', p: [] }), null);
  assert.deepEqual(readWho({ m: 'two', p: [{ n: 5, t: { w: 'Rocket' } }] }), { m: 'two', p: [{ n: '', e: '', t: null }, { n: '', e: '', t: null }] });
});

test('one saved before costs and links still opens', () => {
  const { form, body } = withText(setCell(newForm('itinerary').form, 0, 0, 1, 'Train'));
  const old = { ...form, g: form.g.map((d) => d.map((r) => r.slice(0, 3))) };
  assert.deepEqual(readForm(old, body), form);
  const bill = newForm('split');
  assert.deepEqual(readForm({ ...bill.form, g: bill.form.g.map((d) => d.map((r) => r.slice(0, 2))) }, bill.body), bill.form);
});

test('links open only when they are links', () => {
  assert.equal(linkOf('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(linkOf('example.com/menu'), 'https://example.com/menu');
  for (const bad of ['', 'ask Riley', 'javascript:alert(1)', 'menu', '30.5', 'data:text/html,x']) assert.equal(linkOf(bad), null, bad);
  assert.ok(linkTooLong(`https://example.com/${'x'.repeat(400)}`));
});

test('a trip becomes a bill that adds up, with emails kept', () => {
  const f = trip();
  assert.deepEqual(costsOf(f).map((c) => [c.id, c.name, c.cents]), [['0.0', 'Park walk', 3000], ['1.0', 'Boat', 7001]]);
  assert.equal(costSum(f), 10001);
  const b = billFrom('Costa Rica', payers(f), costsOf(f));
  assert.deepEqual(b.g[0], [['Jordan', '33.34', ''], ['Riley', '33.34', 'riley@example.com'], ['Traveler 3', '33.33', '']]);
  assert.deepEqual([b.a[SPLIT.total], b.a[SPLIT.tax], b.a[SPLIT.place], splitHow(b)?.how], ['100.01', '0', INCLUDED, '50']);
  assert.equal(b.notes, 'From Costa Rica:\n- Park walk: $30\n- Boat: $70.01');
  assert.equal(totals(b)!.pairs.at(-1)![1], '$100.01');
  assert.equal(flipSplit(b).g[0][1][EMAIL], 'riley@example.com', 'swapping amounts leaves emails where they are');
  const { form, body } = withText(b);
  assert.deepEqual(readForm(JSON.parse(JSON.stringify(form)), body), form);
  assert.equal(billFrom('', [], []).g[0].length, 2);
  // an email alone isn't a person on the bill
  assert.equal(totals(setCell(withText(b).form, 0, 2, 0, ''))!.pairs.length, totals(b)!.pairs.length);
});

test('a full itinerary still fits in a synced note', () => {
  const p = (n: number) => ({ n: 'W'.repeat(40), e: 'e'.repeat(120), t: { w: 'Other' as const, no: `${n}`.repeat(40).slice(0, 40), way: 'W'.repeat(80), at: 'W'.repeat(40), code: 'W'.repeat(40) } });
  const f: NoteForm = { v: 1, h: '', k: 'itinerary', a: ['W'.repeat(200), 'W'.repeat(200)], g: Array.from({ length: MAX_LINES }, () => [TEMPLATES.itinerary.cols.map((c) => 'W'.repeat(c.max ?? 200))]), notes: 'n'.repeat(5000), who: { m: 'group', p: Array.from({ length: MAX_PEOPLE }, (_, i) => p(i)) } };
  assert.ok(formText(f).length < 100000, String(formText(f).length));
});

// ---- Photos in their places

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const pic = (n: number, at?: Spot): Photo => ({ id: id(n), w: 4, h: 3, frame: 'tape', ...(at ? { at } : null) });
const spots: Spot[] = ['top', 'd0', 'd1', 'g'];
const where = (list: Photo[]) => list.map((p) => `${Number(p.id.slice(-3))}:${p.at}`).join(' ');

test('one photo per section; the rest go to the gallery', () => {
  assert.equal(where(arrange([pic(1), pic(2), pic(3)], spots)), '1:top 2:g 3:g', 'an older note');
  assert.equal(where(arrange([pic(1, 'd1'), pic(2, 'd1'), pic(3, 'top'), pic(4, 'd9')], spots)), '3:top 1:d1 2:g 4:g');
  assert.deepEqual(arrange(null, spots), []);
});

test('photos move, and trade places when the spot is taken', () => {
  const all = [pic(1, 'top'), pic(2, 'd0'), pic(3, 'g')];
  assert.equal(where(movePhoto(all, spots, id(1), 'd0')), '2:top 1:d0 3:g');
  assert.equal(where(movePhoto(all, spots, id(2), 'd1')), '1:top 2:d1 3:g');
  assert.equal(where(movePhoto(all, spots, id(1), 'g')), '2:d0 1:g 3:g');
  assert.equal(where(movePhoto(all, spots, id(3), 'top')), '3:top 2:d0 1:g');
  for (const s of spots) for (const n of [1, 2, 3]) assert.equal(movePhoto(all, spots, id(n), s).length, 3, 'none is ever lost');
});

test('photos follow their day when a day is removed and put back', () => {
  const all = [pic(1, 'd0'), pic(2, 'd1'), pic(3, 'd2')];
  const less = photosWithoutDay(all, 1);
  assert.equal(where(less), '1:d0 2:g 3:d1');
  assert.deepEqual(photosWithDay(less, 1, id(2)), all);
});

test('a place is saved with its photo, and a made-up one is not', () => {
  assert.equal(readPhotos([pic(1, 'd12')])![0].at, 'd12');
  assert.equal(readPhotos([{ ...pic(1), at: 'attic' }])![0].at, undefined);
});
