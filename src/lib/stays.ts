/*
 * Places to stay on a trip: a hotel with its address, "House in Two Harbors", or a booking link. Kept with an itinerary
 * (see noteForm.ts). Works out what kind of place it is, and reads OpenStreetMap's answer about where it is.
 * Pure functions: they run under `node --test`.
 */
import { linksIn } from './links.ts';
import { clean } from './travelers.ts';

export const STAY_TYPES = ['Hotel', 'Inn or B&B', 'Vacation rental', 'House', 'Apartment', 'Cabin', 'Campground', 'Hostel', 'Boat', 'Friends or family', 'Place to stay'] as const;
export type StayType = (typeof STAY_TYPES)[number];
/** `n` name, `a` address, `l` booking link, `i` picture. `p` is where the pin goes; `near` when that's only the area. */
export type Stay = { t: StayType; n: string; a: string; l: string; i: string; p: [number, number] | null; near: boolean };

export const MAX_STAYS = 8;
const MAX = { n: 120, a: 200, l: 1000, i: 1000 };

// in this order: a houseboat isn't a house, and a guest house is an inn
const WORDS: [StayType, RegExp][] = [
  ['Boat', /\b(house ?boat|boat|yacht|sailboat|catamaran|liveaboard)\b/i],
  ['Hostel', /\bhostel\b/i],
  ['Campground', /\b(camp ?(ground|site)?s?|camping|glamping|tent|rv|yurt)\b/i],
  ['Inn or B&B', /\b(inn|b ?(&|and|n) ?b|bed (&|and) breakfast|guest ?house|pension)\b/i],
  ['Hotel', /\b(hotel|motel|resort|suites?|marriott|hilton|hyatt|sheraton|westin|lodge|ryokan)\b/i],
  ['Vacation rental', /\b(airbnb|vrbo|vacation rental|short[- ]term rental|rental|timeshare)\b/i],
  ['Cabin', /\b(cabin|cottage|chalet|bungalow)\b/i],
  ['Apartment', /\b(apartment|apt|condo(minium)?|flat|loft|studio|penthouse)\b/i],
  ['House', /\b(house|home|villa|townhouse|casa)\b/i],
  ['Friends or family', /\b(friends?|family|mom|dad|parents|grandma|grandpa|aunt|uncle|cousin|sister|brother)('?s)?\b/i],
];
export const typeOf = (text: string): StayType => WORDS.find(([, re]) => re.test(text))?.[0] ?? 'Place to stay';

const SITES: [RegExp, StayType, string][] = [
  [/(^|\.)airbnb\./, 'Vacation rental', 'Airbnb'], [/(^|\.)vrbo\./, 'Vacation rental', 'Vrbo'], [/(^|\.)vacasa\./, 'Vacation rental', 'Vacasa'],
  [/(^|\.)hipcamp\./, 'Campground', 'Hipcamp'], [/(^|\.)(koa|reserveamerica|recreation)\./, 'Campground', ''], [/(^|\.)hostelworld\./, 'Hostel', 'Hostelworld'],
  [/(^|\.)booking\./, 'Hotel', 'Booking.com'], [/(^|\.)hotels\./, 'Hotel', 'Hotels.com'], [/(^|\.)expedia\./, 'Hotel', 'Expedia'], [/(^|\.)(marriott|hilton|hyatt|ihg)\./, 'Hotel', ''],
];
const site = (url: string) => SITES.find(([re]) => re.test(new URL(url).hostname));
/** "Airbnb", for a booking link whose company we know. */
export const companyOf = (url: string): string => { try { return site(url)?.[2] ?? ''; } catch { return ''; } };

/** A name read off the link itself: ".../hotel/us/pavilion-catalina.en-gb.html" is "Pavilion Catalina". Empty when there's none in it. */
export function nameInLink(url: string): string {
  const u = new URL(url);
  const words = u.pathname.split('/').map((s) => { try { return decodeURIComponent(s); } catch { return ''; } })
    .map((s) => s.replace(/\.[a-z]{2}(-[a-z]{2})?\.html?$|\.(html?|aspx?|php)$/i, '').replace(/\.?h\d+\.hotel-information$|\.hotel-information$/i, ''))
    .filter((s) => /[a-z]{3,}[-_][a-z]{2,}/i.test(s) && !/\d{5,}/.test(s));
  const best = words[words.length - 1] ?? '';
  return clean(best.replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, (ch) => ch.toUpperCase()).trim(), MAX.n);
}

const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').replace(/(, )+/g, ', ').replace(/^[, ]+|[, ]+$/g, '');

/** What was typed or pasted, as a place to stay. Null when there's nothing in it. */
export function parseStay(typed: string): Stay | null {
  const link = linksIn(typed)[0] ?? '';
  const words = tidy(link ? typed.replace(/(https?:\/\/|www\.)\S+/gi, ' ') : typed);
  if (!words && !link) return null;
  const none = { i: '', p: null, near: false };
  if (link.length > MAX.l) return null;
  if (link && !words) {
    const n = nameInLink(link);
    return { ...none, t: site(link)?.[1] ?? typeOf(n), n: n || companyOf(link), a: '', l: link };
  }
  const cut = words.indexOf(', ');
  const rest = cut < 0 ? '' : words.slice(cut + 2);
  // "513 Crescent Ave, Avalon" has no name in front; "Pavilion Hotel, 513 Crescent Ave" does
  const [n, a] = /^\d+\w?\s/.test(words) ? ['', words] : rest ? [words.slice(0, cut), rest] : [words, ''];
  const t = typeOf(n || words);
  return { ...none, t: t === 'Place to stay' && link ? site(link)?.[1] ?? t : t, n: clean(n, MAX.n), a: clean(a, MAX.a), l: link };
}

export const stayName = (s: Stay) => s.n.trim() || s.a.trim().split(',')[0] || companyOf(s.l) || s.t;

/** One question for the map. `near`: it can only find the area. `like`: a list of places, to pick the closest name from. */
export type Query = { q: string; near: boolean; like?: string };
const LISTS: Partial<Record<StayType, string>> = { Hotel: 'hotel', 'Inn or B&B': 'hotel', 'Place to stay': 'hotel', Hostel: 'hostel', Campground: 'camp site' };
// "Pavilion Hotel Avalon CA", typed without a comma
const RUN_ON = /^(\S.*?\s(?:hotel|motel|inn|lodge|resort|hostel|campground))\s+((?!(?:and|by|at|in|near|on|of|the|express|suites?|club|spa|collection|residences?)\b)[a-z].{2,})$/i;

/** What to ask, the most exact first. `where` is the trip's own "Where", which tells two towns of one name apart. */
export function mapQueries(s: Stay, where: string): Query[] {
  const trip = where.trim();
  const plus = (x: string) => (trip && !x.toLowerCase().includes(trip.toLowerCase()) ? `${x}, ${trip}` : x);
  const out: Query[] = [];
  const add = (q: string, near: boolean, like?: string) => { const v = tidy(q).slice(0, 200); if (v.length > 2 && !out.some((x) => x.q === v)) out.push({ q: v, near, ...(like ? { like } : null) }); };
  const run = s.a ? null : RUN_ON.exec(s.n);
  const [n, a] = run ? [run[1], run[2]] : [s.n === companyOf(s.l) ? '' : s.n, s.a];
  const area = /\b(?:in|at|near|by)\s+(.{3,})$/i.exec(n)?.[1];
  // a street number makes an address exact; "Avalon, CA" is only the area
  const exact = /\d/.test(a.split(',')[0]);
  if (exact) { add(a, false); add(plus(a), false); }
  if (n && !(area && !a)) {
    const around = a || trip;
    add(around ? `${n}, ${around}` : n, false);
    // spelled another way on the map: look through the places there
    const list = LISTS[s.t];
    const town = exact ? tidy(a.slice(a.indexOf(',') + 1)) : around;
    if (list && town && !(exact && !a.includes(','))) add(`${list} in ${town}`, false, n);
  }
  if (area) { add(plus(area), true); add(area, true); }
  if (a && !exact) { add(a, true); add(plus(a), true); }
  return out.slice(0, 5);
}
export const mapUrl = ({ q, like }: Query) => `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: 'jsonv2', limit: like ? '40' : '1', addressdetails: '1', 'accept-language': 'en' })}`;

const COMMON = /\b(the|a|an|and|hotels?|motel|inn|resort|lodge|spa|suites?|hostel|campground|camp|site)\b/g;
const core = (s: string) => { const v = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' '); return (v.replace(COMMON, ' ').trim() || v.trim()).split(/\s+/); };
function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** How alike two names are, 0 to 1: "Pavilion Hotel" and "The Pavillion" are close. */
export function alike(want: string, got: string): number {
  const [w, g] = [core(want), core(got)];
  if (!w[0] || !g[0]) return 0;
  const near = (x: string, y: string) => 1 - apart(x, y) / Math.max(x.length, y.length);
  const words = w.reduce((s, x) => s + Math.max(...g.map((y) => near(x, y))), 0) / w.length;
  // words the other name has and this one doesn't count against it a little
  return Math.max(near(w.join(''), g.join('')), words - 0.06 * Math.max(0, g.length - w.length));
}

const OSM: Record<string, StayType> = { hotel: 'Hotel', motel: 'Hotel', guest_house: 'Inn or B&B', hostel: 'Hostel', camp_site: 'Campground', caravan_site: 'Campground', apartment: 'Apartment', apartments: 'Apartment', chalet: 'Cabin', cabin: 'Cabin', house: 'House', detached: 'House', houseboat: 'Boat' };
const field = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
/** "513 Crescent Avenue, Avalon, CA 90704", when the map knows the street. */
function addressOf(raw: unknown): string {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!field(a.road)) return '';
  const state = /^US-([A-Z]{2})$/.exec(field(a['ISO3166-2-lvl4']))?.[1] ?? '';
  const town = field(a.city) || field(a.town) || field(a.village) || field(a.hamlet) || field(a.county);
  return clean([[field(a.house_number), field(a.road)].filter(Boolean).join(' '), town, state ? `${state} ${field(a.postcode)}`.trim() : field(a.country)].filter(Boolean).join(', '), MAX.a);
}
export type Spot = { p: [number, number]; t: StayType | null; near: boolean; a: string };
/** OpenStreetMap's best answer, or with `like` the one whose name is closest. `near` when it found a town or a region, not a building. */
export function readSpot(raw: unknown, like?: string): Spot | null {
  const list = (Array.isArray(raw) ? raw : []) as Record<string, unknown>[];
  const at = (r: Record<string, unknown> | undefined): [number, number] | null => {
    const [lat, lng] = [Number(r?.lat), Number(r?.lon)];
    return !r || r.lat == null || r.lon == null || !(Math.abs(lat) <= 85) || !(Math.abs(lng) <= 180) ? null : [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5];
  };
  let r = list[0];
  if (like) {
    // the list can wander to a town of the same name far away
    const home = at(list[0]);
    const best = list.filter((x) => { const p = at(x); return p && home && Math.abs(p[0] - home[0]) < 1 && Math.abs(p[1] - home[1]) < 1; })
      .map((x) => ({ x, how: alike(like, field(x.name)) })).sort((a, b) => b.how - a.how)[0];
    if (!best || best.how < 0.75) return null;
    r = best.x;
  }
  const p = at(r);
  if (!p) return null;
  const near = (r.category === 'place' && r.type !== 'house') || r.category === 'boundary' || r.category === 'natural';
  return { p, t: OSM[String(r.type)] ?? null, near, a: near ? '' : addressOf(r.address) };
}

/** The map pictures that fill a box of this size with the place in the middle. */
export function tiles([lat, lng]: [number, number], zoom: number, w: number, h: number): { key: string; url: string; left: number; top: number }[] {
  const n = 2 ** zoom;
  const rad = (lat * Math.PI) / 180;
  const left = ((lng + 180) / 360) * n * 256 - w / 2;
  const top = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n * 256 - h / 2;
  const out = [];
  for (let x = Math.floor(left / 256); x * 256 < left + w; x++) for (let y = Math.floor(top / 256); y * 256 < top + h; y++) {
    if (y >= 0 && y < n) out.push({ key: `${x}.${y}`, url: `https://tile.openstreetmap.org/${zoom}/${((x % n) + n) % n}/${y}.png`, left: Math.round(x * 256 - left), top: Math.round(y * 256 - top) });
  }
  return out;
}
/** Opens the place in the person's maps app: by its words when there are some, since they say more than a point. */
export const directions = (s: Pick<Stay, 'n' | 'a' | 'p'>) => `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: s.a ? [s.n, s.a].filter(Boolean).join(', ') : s.p ? s.p.join(',') : s.n })}`;

/** "Pavilion Hotel (hotel), 513 Crescent Ave, Avalon" for the note's text. */
export function stayLines(stays: Stay[] | undefined): string[] {
  if (!stays?.length) return [];
  return ['Where to stay', ...stays.map((s) => {
    const name = stayName(s);
    const kind = s.t === 'Place to stay' || name.toLowerCase().includes(s.t.toLowerCase()) ? '' : ` (${s.t.toLowerCase()})`;
    return `- ${name}${kind}${s.a && s.a.split(',')[0] !== name ? `, ${s.a}` : ''}${s.l ? ` ${s.l}` : ''}`;
  })];
}

export const isPicture = (v: string) => /^https:\/\/[^\s"'<>]+$/i.test(v) && v.length <= MAX.i;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
export const tidyStay = (s: Stay): Stay => ({ ...s, n: clean(s.n, MAX.n), a: clean(s.a, MAX.a) });
/** Places as saved, checked. */
export function readStays(raw: unknown): Stay[] {
  return (Array.isArray(raw) ? raw : []).slice(0, MAX_STAYS).flatMap((x): Stay[] => {
    if (!x || typeof x !== 'object') return [];
    const r = x as Record<string, unknown>;
    const p = Array.isArray(r.p) && r.p.length === 2 && r.p.every((v) => typeof v === 'number' && Number.isFinite(v)) && Math.abs(r.p[0]) <= 85 && Math.abs(r.p[1]) <= 180 ? (r.p as [number, number]) : null;
    const l = linksIn(str(r.l))[0] ?? '';
    return [{ t: STAY_TYPES.find((t) => t === r.t) ?? 'Place to stay', n: clean(str(r.n), MAX.n), a: clean(str(r.a), MAX.a), l: l.length <= MAX.l ? l : '', i: isPicture(str(r.i)) ? str(r.i) : '', p, near: !!r.near }];
  });
}
