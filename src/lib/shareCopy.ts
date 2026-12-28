/* The copy of an itinerary or a bill that invited people see. Leaves out emails, booking codes and the owner's own Notes. Pure functions. */
import type { Copy, Guest } from '../../supabase/functions/share/copy.ts';
import { readCopy, readGuests } from '../../supabase/functions/share/copy.ts';
import { billShares, costsOf, linkOf, money, PLAN, seenOf, SPLIT, tripTotal, type NoteForm } from './noteForm.ts';
import { fingerprint } from './noteFormat.ts';
import { payLink, payWay } from './payWays.ts';
import { arrange, type Photo, type Spot } from './photos.ts';
import { stayName } from './stays.ts';
import { going, hasTravel, personName, travelText } from './travelers.ts';

/** The owner's name as the doc has it; empty when it's only "Me". */
export const hostOf = (f: NoteForm): string => {
  const n = (f.k === 'itinerary' ? f.who?.p[0]?.n ?? '' : f.g[0]?.[0]?.[0] ?? '').trim();
  return /^(me|you|i)$/i.test(n) ? '' : n;
};
/** The other people on it. */
export const guestsOf = (f: NoteForm): Guest[] => readGuests(f.k === 'itinerary'
  ? (f.who ? going(f.who) : []).map((p, i) => ({ row: i, name: personName(p, i), email: p.e }))
  : billShares(f).map((p, i) => ({ row: i, name: p.name, email: p.email })));

/** Names a line by its words, so comments stay with it when lines move. */
const naming = (kind: 'p' | 's') => {
  const used = new Map<string, number>();
  return (...text: string[]) => {
    const h = `${kind}-${fingerprint(text.map((t) => t.trim().toLowerCase()).join('|')).replace(/[^a-z0-9]/gi, '').toLowerCase()}`;
    const n = (used.get(h) ?? 0) + 1;
    used.set(h, n);
    return n > 1 ? `${h}-${n}` : h;
  };
};

export function makeCopy(f: NoteForm, title: string, host: string, photos: Photo[] | null | undefined): Copy | null {
  const trip = f.k === 'itinerary';
  if (!trip && f.k !== 'split') return null;
  const spots: Spot[] = trip ? ['top', ...(f.stay ?? []).map((_, n): Spot => `s${n}`), ...f.g.map((_, g): Spot => `d${g}`), 'g'] : ['top', 'people', 'g'];
  const placed = arrange(photos, spots);
  const at = (s: Spot) => placed.find((p) => p.at === s)?.id ?? '';
  const [plan, stay] = [naming('p'), naming('s')];
  const costs = new Map(costsOf(f).map((c) => [c.id, money(c.cents)]));
  const page = (typed: string) => { const s = seenOf(f, linkOf(typed) ?? ''); return { page: s?.n ?? '', image: s?.i ?? '' }; };
  const people = trip ? [] : billShares(f);
  const way = trip ? null : payWay(f.a[SPLIT.pay]);
  return readCopy({
    v: 1, kind: trip ? 'trip' : 'bill', title: title.trim() || (trip ? 'Trip itinerary' : 'Split bill'), host,
    where: trip ? f.a[0] : '', dates: trip ? f.a[1] : '', say: f.say ?? '',
    who: trip && f.who && f.who.m !== 'me' ? going(f.who).map((p, i) => ({ name: i ? personName(p, i) : host || personName(p, i), travel: hasTravel(p.t) ? travelText(p.t) : '' })) : [],
    stays: (f.stay ?? []).map((s, n) => { const name = stayName(s); return { id: stay(s.n, s.a, s.l), name, type: s.t, address: s.a.split(',')[0] === name && !s.n ? s.a.slice(name.length).replace(/^, /, '') : s.a, link: s.l, image: s.i, at: s.p, near: s.near, photo: at(`s${n}`) }; }),
    days: trip ? f.g.map((rows, g) => ({
      photo: at(`d${g}`),
      plans: rows.flatMap((r, i) => (r.some((v) => v.trim()) ? [{ id: plan(r[PLAN.plan], r[PLAN.note]), time: r[PLAN.time], plan: r[PLAN.plan], note: r[PLAN.note], cost: costs.get(`${g}.${i}`) ?? '', link: linkOf(r[PLAN.link]) ?? '', ...page(r[PLAN.link]) }] : [])),
    })) : [],
    total: tripTotal(f), photo: at('top'),
    gallery: placed.filter((p) => p.at === 'g' || p.at === 'people').map((p) => p.id),
    bill: trip ? null : {
      rows: people.map((p, i) => ({ name: i ? p.name : host || p.name, pays: p.pays })), sums: people.length ? people[0].sums : [],
      way: way?.name ?? '', to: way ? f.a[SPLIT.to] : '', link: way ? payLink(way.id, f.a[SPLIT.to].trim()) ?? '' : '',
    },
  });
}

/** The invitation in the address: "#shared=…", and whether its "stop these emails" was used. */
export function guestFrom(url: string): { token: string; stop: boolean } | null {
  try {
    const q = new URLSearchParams(new URL(url).hash.slice(1));
    const token = q.get('shared') ?? '';
    return token ? { token, stop: q.get('stop') === '1' } : null;
  } catch { return null; }
}
export const guestAddress = (origin: string, token: string) => `${origin}/#shared=${token}`;
