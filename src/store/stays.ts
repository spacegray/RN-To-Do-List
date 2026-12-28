import { mapQueries, mapUrl, readSpot, typeOf, isPicture, type Stay } from '../lib/stays';
import { supabase } from '../lib/supabase';
import { clean } from '../lib/travelers';
import { useAuth } from './auth';

/*
 * Finds a place to stay on the map, and reads a booking page. Only when asked: OpenStreetMap's free search allows one
 * question a second and no guessing while someone types.
 */

let last = 0;
async function ask(url: string): Promise<unknown> {
  const wait = last + 1100 - Date.now();
  last = Math.max(Date.now(), last + 1100);
  if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

/** The place with its pin, or without one when the map doesn't know it. */
export async function findStay(s: Stay, where: string): Promise<Stay> {
  for (const { q, near } of mapQueries(s, where)) {
    const spot = readSpot(await ask(mapUrl(q)));
    if (spot) return { ...s, p: spot.p, near: near || spot.near, t: s.t === 'Place to stay' && spot.t && !near ? spot.t : s.t };
  }
  return { ...s, p: null, near: false };
}

/** What a booking page says about itself. Our server reads it, since a browser may not. Unchanged when it can't. */
export async function readBooking(s: Stay): Promise<Stay> {
  if (!s.l || !supabase || !useAuth.getState().session) return s;
  const { data, error } = await supabase.functions.invoke('share', { body: { do: 'look', url: s.l } });
  if (error || !data) return s;
  const d = data as { name?: string; address?: string; image?: string; at?: [number, number] | null };
  const n = clean(d.name ?? '', 120) || s.n;
  const t = typeOf(n);
  return { ...s, n, a: s.a || clean(d.address ?? '', 200), i: isPicture(d.image ?? '') ? d.image! : '', t: t === 'Place to stay' ? s.t : t, p: d.at ?? s.p, near: false };
}
