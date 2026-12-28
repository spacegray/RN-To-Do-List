import test from 'node:test';
import assert from 'node:assert/strict';
import { alike, directions, mapQueries, nameInLink, parseStay, readSpot, readStays, stayLines, tiles, typeOf } from '../src/lib/stays.ts';
import { costSum, newForm, PLAN, readForm, seenOf, setAbout, setCell, setNoSum, setSay, setSeen, setStays, tripTotal, withText } from '../src/lib/noteForm.ts';
import { shelfDocs, tripDates, untilTrip } from '../src/lib/tripDates.ts';

test('a hotel with its address is taken apart', () => {
  const s = parseStay('Pavilion Hotel, 513 Crescent Ave,  Avalon,  90704,  CA,')!;
  assert.deepEqual([s.t, s.n, s.a], ['Hotel', 'Pavilion Hotel', '513 Crescent Ave, Avalon, 90704, CA']);
  assert.deepEqual(mapQueries(s, 'Catalina Island')[0], { q: '513 Crescent Ave, Avalon, 90704, CA', near: false });
});
test('a vague one is kept as it is, and looked for around the trip', () => {
  const s = parseStay('House in Two Harbors')!;
  assert.deepEqual([s.t, s.n, s.a], ['House', 'House in Two Harbors', '']);
  assert.deepEqual(mapQueries(s, 'Catalina Island')[0], { q: 'Two Harbors, Catalina Island', near: true });
});
test('kinds of places', () => {
  for (const [text, t] of [['Houseboat on the lake', 'Boat'], ['Guest house', 'Inn or B&B'], ['Harbor Inn', 'Inn or B&B'], ['Our Airbnb', 'Vacation rental'], ['Hermit Gulch Campground', 'Campground'], ['2 bedroom condo', 'Apartment'], ["Mom's place", 'Friends or family'], ['The Blue Door', 'Place to stay']]) assert.equal(typeOf(text), t, text);
});
test('booking links give a name when they have one', () => {
  assert.equal(nameInLink('https://www.booking.com/hotel/us/pavilion-catalina.en-gb.html'), 'Pavilion Catalina');
  const a = parseStay('https://www.airbnb.com/rooms/12345678?check_in=2027-02-20')!;
  assert.deepEqual([a.t, a.n], ['Vacation rental', 'Airbnb']);
  assert.deepEqual(mapQueries(a, 'Avalon'), []);
  assert.equal(parseStay('Beach house https://www.vrbo.com/123')!.n, 'Beach house');
  assert.equal(parseStay('  , '), null);
});
test('the map answer, and the pictures around it', () => {
  assert.deepEqual(readSpot([{ lat: '33.3428', lon: '-118.3273', category: 'tourism', type: 'hotel' }]), { p: [33.3428, -118.3273], t: 'Hotel', near: false, a: '' });
  assert.equal(readSpot([{ lat: '33.4', lon: '-118.5', category: 'place', type: 'village' }])!.near, true);
  assert.equal(readSpot([]), null);
  assert.equal(readSpot([{ lat: null, lon: null }]), null);
  const t = tiles([33.3428, -118.3273], 15, 300, 130);
  assert.ok(t.some((x) => x.left <= 150 && x.left + 256 > 150 && x.top <= 65 && x.top + 256 > 65), 'one is under the pin');
  assert.ok(t.every((x) => /^https:\/\/tile\.openstreetmap\.org\/15\/\d+\/\d+\.png$/.test(x.url)));
});
test('saved places are checked', () => {
  const [s] = readStays([{ t: 'Castle', n: 'X\u0000Y', a: 5, l: 'javascript:alert(1)', i: 'http://a.com/x.jpg', p: [999, 0] }]);
  assert.deepEqual(s, { t: 'Place to stay', n: 'X Y', a: '', l: '', i: '', p: null, near: false });
  assert.match(directions({ n: 'Pavilion Hotel', a: 'Avalon', p: null }), /query=Pavilion\+Hotel%2C\+Avalon/);
});
test('stays and the note to the group are saved with the trip and in its text', () => {
  const f = setSay(setStays(setAbout(newForm('itinerary').form, 0, 'Catalina Island'), [parseStay('Pavilion Hotel, 513 Crescent Ave, Avalon')!]), 'Meet at 9:00 am');
  const { form, body } = withText(f);
  assert.match(body, /Meet at 9:00 am\n\nWhere to stay\n- Pavilion Hotel, 513 Crescent Ave, Avalon/);
  assert.deepEqual(readForm(JSON.parse(JSON.stringify(form)), body), form);
  assert.deepEqual(stayLines([]), []);
});

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();
test('trip dates', () => {
  const from = day(2026, 12, 28);
  const is = (text: string, a: number | null, b = a) => assert.deepEqual(tripDates(text, from), a == null ? null : { start: a, end: b }, text);
  is('Feb 20 - 27', day(2027, 2, 20), day(2027, 2, 27));
  is('February 20th to March 2nd, 2027', day(2027, 2, 20), day(2027, 3, 2));
  is('Dec 30 - Jan 2', day(2026, 12, 30), day(2027, 1, 2));
  is('Fri Jan 8 – Sun Jan 10', day(2027, 1, 8), day(2027, 1, 10));
  is('1/8-1/10', day(2027, 1, 8), day(2027, 1, 10));
  is('8 Jan 2027', day(2027, 1, 8));
  is('2027-01-08 to 2027-01-10', day(2027, 1, 8), day(2027, 1, 10));
  is('Dec 12', day(2026, 12, 12));
  is('Feb 31', null);
  is('this weekend', null);
  is('', null);
});
test('the shelf shows trips to come first, then other docs', () => {
  const now = day(2026, 12, 28);
  const doc = (id: string, k: 'itinerary' | 'split', dates = '', updatedAt = now) => ({ id, title: id, createdAt: now, updatedAt, ...withText(k === 'itinerary' ? setAbout(newForm(k).form, 1, dates) : newForm(k).form) });
  const { trips, recent } = shelfDocs([doc('old', 'itinerary', 'Dec 1 - 5'), doc('none', 'itinerary'), doc('feb', 'itinerary', 'Feb 2'), doc('jan', 'itinerary', 'Jan 2'), doc('bill', 'split', '', now + 1), { ...doc('text', 'split'), body: 'changed' }], now);
  assert.deepEqual(trips.map((x) => x.doc.id), ['jan', 'feb', 'none']);
  assert.deepEqual(recent.map((x) => x.doc.id), ['bill', 'old']);
  assert.equal(untilTrip({ start: day(2027, 1, 2), end: day(2027, 1, 4) }, now), 'In 5 days');
  assert.equal(untilTrip({ start: day(2026, 12, 27), end: day(2026, 12, 30) }, now), 'Now');
});

test('a hotel is found by its name and town, however it is spelled', () => {
  const asks = (x: string, where = '') => mapQueries(parseStay(x)!, where).map((q) => [q.q, q.near, q.like ?? '']);
  assert.deepEqual(asks('Pavillion Hotel, Avalon, CA').slice(0, 3), [['Pavillion Hotel, Avalon, CA', false, ''], ['hotel in Avalon, CA', false, 'Pavillion Hotel'], ['Avalon, CA', true, '']]);
  assert.deepEqual(asks('Pavilion Hotel Avalon CA')[1], ['hotel in Avalon CA', false, 'Pavilion Hotel']);
  assert.deepEqual(asks('Pavilion Hotel', 'Avalon')[1], ['hotel in Avalon', false, 'Pavilion Hotel']);
  assert.deepEqual(asks('Holiday Inn Express', 'Avalon')[0], ['Holiday Inn Express, Avalon', false, '']);
  for (const [a, b] of [['Pavilion Hotel', 'Pavillon Hotel'], ['Pavillion', 'The Pavilion Hotel'], ['Hotel St Lauren', 'Hotel St. Lauren'], ['Glenmore Hotel', 'Glenmore Plaza Hotel']]) assert.ok(alike(a, b) >= 0.75, `${a} / ${b}`);
  for (const [a, b] of [['Pavilion Hotel', 'Avalon Hotel'], ['Pavilion Hotel', 'Hotel Metropole'], ['Blue Door Inn', 'Seaport Village Inn']]) assert.ok(alike(a, b) < 0.75, `${a} / ${b}`);
  const at = (name: string, lat: string, more = {}) => ({ name, lat, lon: '-118.3', category: 'tourism', type: 'hotel', ...more });
  const found = readSpot([at('Hotel Atwater', '33.34'), at('Pavillon Hotel', '33.35', { address: { house_number: '513', road: 'Crescent Avenue', town: 'Avalon', 'ISO3166-2-lvl4': 'US-CA', postcode: '90704' } }), at('Pavilion Hotel', '52.1')], 'Pavilion Hotel')!;
  assert.deepEqual([found.p[0], found.a], [33.35, '513 Crescent Avenue, Avalon, CA 90704']); // not the one far away
  assert.equal(readSpot([at('Hotel Atwater', '33.34')], 'Pavilion Hotel'), null);
});
test('costs stay on their plans, and only ticked ones are in the total', () => {
  let f = newForm('itinerary').form!;
  f = { ...f, g: [[['', 'Ferry', '', '60', 'https://example.com/ferry', ''], ['', 'Dinner', '', '40', '', '']]] };
  assert.equal(tripTotal(f), '$100');
  f = setCell(f, 0, 1, PLAN.out, 'x');
  assert.deepEqual([costSum(f), f.g[0][1][PLAN.cost]], [6000, '40']);
  f = setSeen(f, { l: 'https://example.com/ferry', n: 'Ferry times', i: 'https://example.com/a.jpg' });
  const saved = withText(setNoSum(f, true));
  assert.ok(!saved.body.includes('Trip total')); assert.match(saved.body, /Dinner, \$40/);
  const back = readForm(JSON.parse(JSON.stringify(saved.form)), saved.body)!;
  assert.deepEqual([tripTotal(back), tripTotal(setNoSum(back, false)), back.g[0][1][PLAN.out], seenOf(back, 'https://example.com/ferry')?.n], ['', '$60', 'x', 'Ferry times']);
  // a page no plan links to any more is forgotten
  assert.equal(setSeen(setCell(back, 0, 0, PLAN.link, 'https://example.com/b'), { l: 'https://example.com/b', n: 'B', i: '' }).seen!.length, 1);
});
