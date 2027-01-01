import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEmail, isSpot, readCopy, readGuests } from '../supabase/functions/share/copy.ts';
import { inviteEmail, safe } from '../supabase/functions/share/email.ts';
import { isPrivate, openable, readLook, readPage } from '../supabase/functions/share/look.ts';
import { guestFrom, guestsOf, makeCopy } from '../src/lib/shareCopy.ts';
import { newForm, setNotes, setSay, setStays, type NoteForm } from '../src/lib/noteForm.ts';
import { parseStay } from '../src/lib/stays.ts';

const travel = { w: 'Flight', no: '214', way: 'San Diego to San José', at: 'Feb 20', code: 'QX7PLM' };
const trip = (): NoteForm => {
  let f: NoteForm = { ...newForm('itinerary').form, a: ['Costa Rica', 'Feb 20 to 27'], who: { m: 'group', p: [{ n: 'Jordan', e: '', t: travel as never }, { n: 'Riley', e: 'Riley@Example.com', t: travel as never }, { n: 'Alex', e: '', t: null }] }, g: [[['9 am', 'Park walk', 'Bring water', '90', 'https://example.com/park']]] };
  f = setSay(setStays(f, [parseStay('Pavilion Hotel, 513 Crescent Ave, Avalon, CA')!]), 'Meet at 9:00am');
  return setNotes(f, 'my own secret');
};

test('a copy leaves out emails, booking codes and the Notes box', () => {
  const c = makeCopy(trip(), 'Costa Rica', 'Jordan', null)!;
  const all = JSON.stringify(c);
  for (const gone of ['xample.com"', 'QX7PLM', 'secret']) assert.ok(!all.toLowerCase().includes(gone.toLowerCase()), gone);
  assert.match(all, /Meet at 9:00am/); assert.match(all, /Pavilion Hotel/); assert.match(all, /Park walk/); assert.match(all, /\$90/);
  assert.deepEqual(readCopy(JSON.parse(all)), c); // the server keeps it as it is
});

test('comments stay with a plan when it moves', () => {
  const f = trip();
  const id = (x: NoteForm) => makeCopy(x, '', 'Jordan', null)!.days.flatMap((d) => d.plans).find((p) => p.plan === 'Park walk')!.id;
  const moved = { ...f, g: [[['', 'Breakfast', '', '', '']], ...f.g] };
  assert.equal(id(f), id(moved));
  assert.ok(isSpot(id(f)));
});

test('the people invited are everyone but the owner', () => {
  assert.deepEqual(guestsOf(trip()), [{ row: 1, name: 'Riley', email: 'riley@example.com' }, { row: 2, name: 'Alex', email: '' }]);
  assert.deepEqual(readGuests([{ row: 0, name: 'x' }, { row: 1, name: 'A', email: 'a@b.co, c@d.co' }, { row: 1, name: 'again' }]), [{ row: 1, name: 'A', email: '' }]);
  assert.ok(isEmail('a@b.co')); assert.ok(!isEmail('a@b.co\r\nBcc: x@y.co'));
});

test('a copy from outside is cleaned', () => {
  assert.equal(readCopy({ v: 1, kind: 'other' }), null);
  const c = readCopy({ v: 1, kind: 'trip', stays: [{ link: 'javascript:alert(1)', image: 'http://x.co/a.png', at: [999, 0] }], days: [{ plans: [{ link: 'data:text/html,x' }] }] })!;
  assert.deepEqual([c.stays[0].link, c.stays[0].image, c.stays[0].at, c.days[0].plans[0].link], ['', '', null, '']);
});

test('the invitation carries no code and no adverts', () => {
  const m = inviteEmail({ host: '<b>Jordan</b>', name: 'Riley', title: 'Win at www.spam.com now', kind: 'trip', token: 'ab' });
  assert.ok(!m.html.includes('<b>Jordan')); assert.ok(!m.html.includes('spam.com')); assert.ok(m.html.includes('/#shared=ab'));
  assert.equal(safe('Go to cheap-pills.shop today', 60), 'Go to today');
  assert.deepEqual(guestFrom('https://planandfigure.com/#shared=ab&stop=1'), { token: 'ab', stop: true });
  assert.equal(guestFrom('https://planandfigure.com/'), null);
});

test('only public web pages are opened', async () => {
  for (const ip of ['127.0.0.1', '10.0.0.4', '169.254.169.254', '192.168.1.1', '172.20.0.1', '::1', 'fd00::1', '::ffff:10.0.0.1', '100.64.0.1']) assert.ok(isPrivate(ip), ip);
  for (const ip of ['93.184.216.34', '2606:2800:220:1::1']) assert.ok(!isPrivate(ip), ip);
  for (const u of ['http://localhost/', 'https://127.0.0.1/', 'https://2130706433/', 'https://[::1]/', 'ftp://a.co/', 'https://a.co:8080/', 'https://u:p@a.co/', 'https://db.internal/']) assert.equal(openable(u), null, u);
  const page = (body: string, init: ResponseInit = {}) => new Response(body, { headers: { 'content-type': 'text/html' }, ...init });
  const asked: string[] = [];
  const net = (ip: string, answer: (u: string) => Response) => ({ resolve: async () => [ip], fetch: (async (u: URL) => { asked.push(String(u)); return answer(String(u)); }) as unknown as typeof fetch });
  assert.equal(await readPage('https://a.co/', net('10.0.0.1', () => page('x'))), null); // a public name pointing inside
  assert.equal(await readPage('https://a.co/', net('93.184.216.34', () => page('', { status: 302, headers: { location: 'http://169.254.169.254/' } }))), null);
  assert.deepEqual(asked, ['https://a.co/']); // neither inside address was opened
  assert.equal(await readPage('https://a.co/', net('93.184.216.34', () => page('hello'))), 'hello');
});

test('a booking page gives its name, address, picture and place', () => {
  const ld = JSON.stringify({ '@graph': [{ '@type': 'Hotel', name: 'Pavilion &amp; Sea', address: { streetAddress: '513 Crescent Ave', addressLocality: 'Avalon', addressRegion: 'CA', postalCode: '90704' }, geo: { latitude: 33.34, longitude: -118.32 } }] });
  assert.deepEqual(readLook(`<meta property="og:image" content="/a.jpg"><script type="application/ld+json">${ld}</script>`, 'https://x.co/h'),
    { name: 'Pavilion & Sea', address: '513 Crescent Ave, Avalon, CA 90704', image: 'https://x.co/a.jpg', at: [33.34, -118.32] });
  assert.equal(readLook('<meta content="Beach house | Rentals" property="og:title">', 'https://x.co/')!.name, 'Beach house');
  assert.equal(readLook('<title>Just a moment...</title>', 'https://x.co/'), null);
});

test('an activity page gives its meeting point and the price an adult pays', () => {
  const page = (body: string, head = '') => readLook(`<title>Boat trip | Tours</title>${head}<body>${body}</body>`, 'https://tours.co/boat')!;
  const boat = page('<h3>&euro;59.00</h3><h4>Meeting Point</h4><p>Altea Marina (20 min. from the centre). Directions follow.</p><p>Children (4-12): &euro;37<br>Over-65s: &euro;48<br>Adults (13-64 years): &euro;59<br>Drink vouchers cost &euro;15</p>');
  assert.equal(boat.address, 'Altea Marina');
  assert.deepEqual(boat.price, { amount: '59', currency: 'EUR', label: 'Adults (13-64 years)' });
  assert.deepEqual(page('<p>Tickets from 1,800 THB per person</p>').price, { amount: '1800', currency: 'THB', label: 'From' });
  assert.equal(page('<p>Save $20 today</p><p>Deposit: $50</p>').price, undefined);
  const ld = (x: object) => `<script type="application/ld+json">${JSON.stringify(x)}</script>`;
  const show = page('', ld({ '@type': 'Event', name: 'Night show', location: { address: { streetAddress: '9 Sea Rd, Town', addressLocality: 'Town', addressCountry: 'Spain' } }, offers: [{ price: '25', priceCurrency: 'EUR', name: 'Child' }, { price: 40.5, priceCurrency: 'EUR', name: 'Adult' }] }));
  assert.deepEqual([show.name, show.address, show.price], ['Night show', '9 Sea Rd, Town, Spain', { amount: '40.50', currency: 'EUR', label: 'Adult' }]);
  // a hotel's price changes with the dates, so only a nightly one counts
  assert.equal(page('<p>Breakfast price: $20</p>', ld({ '@type': 'Hotel', name: 'Sea Hotel' })).price, undefined);
  assert.equal(page('<p>From $180 per night</p>', ld({ '@type': 'Hotel', name: 'Sea Hotel' })).price!.label, 'Per night');
});
