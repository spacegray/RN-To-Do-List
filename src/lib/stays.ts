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

/** What to ask the map for, the most exact first. `where` is the trip's own "Where", which tells two towns of one name apart. */
export function mapQueries(s: Stay, where: string): { q: string; near: boolean }[] {
  const at = where.trim();
  const plus = (x: string) => (at && !x.toLowerCase().includes(at.toLowerCase()) ? `${x}, ${at}` : x);
  const out: { q: string; near: boolean }[] = [];
  const add = (q: string, near: boolean) => { const v = tidy(q).slice(0, 200); if (v.length > 2 && !out.some((x) => x.q === v)) out.push({ q: v, near }); };
  // a street number makes an address exact; "Avalon, CA" is only the area
  if (s.a) { const exact = /\d/.test(s.a.split(',')[0]); add(s.a, !exact); add(plus(s.a), !exact); if (s.n) add(`${s.n}, ${s.a}`, false); }
  const area = /\b(?:in|at|near|by)\s+(.{3,})$/i.exec(s.n)?.[1];
  if (area) { add(plus(area), true); add(area, true); }
  else if (s.n && s.n !== companyOf(s.l)) add(plus(s.n), false);
  return out.slice(0, 3);
}
export const mapUrl = (q: string) => `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q, format: 'jsonv2', limit: '1', 'accept-language': 'en' })}`;

const OSM: Record<string, StayType> = { hotel: 'Hotel', motel: 'Hotel', guest_house: 'Inn or B&B', hostel: 'Hostel', camp_site: 'Campground', caravan_site: 'Campground', apartment: 'Apartment', apartments: 'Apartment', chalet: 'Cabin', cabin: 'Cabin', house: 'House', detached: 'House', houseboat: 'Boat' };
/** OpenStreetMap's best answer. `near` when it found a town or a region, not a building. */
export function readSpot(raw: unknown): { p: [number, number]; t: StayType | null; near: boolean } | null {
  const r = (Array.isArray(raw) ? raw[0] : null) as Record<string, unknown> | null;
  const [lat, lng] = [Number(r?.lat), Number(r?.lon)];
  if (!r || r.lat == null || r.lon == null || !(Math.abs(lat) <= 85) || !(Math.abs(lng) <= 180)) return null;
  return { p: [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5], t: OSM[String(r.type)] ?? null, near: r.category === 'place' && r.type !== 'house' || r.category === 'boundary' || r.category === 'natural' };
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
