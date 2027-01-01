import { mapQueries, mapUrl, readSpot, typeOf, isPicture, type Stay } from '../lib/stays';
import { CURRENCIES } from '../lib/currency';
import { isBad } from '../lib/noteForm';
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
  for (const q of mapQueries(s, where)) {
    const spot = readSpot(await ask(mapUrl(q)), q.like);
    if (!spot || (spot.near && !q.near)) continue;
    const near = q.near || spot.near;
    // the street, when only the town was typed
    const a = !near && spot.a && !/\d/.test(s.a.split(',')[0]) ? spot.a : s.a;
    return { ...s, a, p: spot.p, near, t: s.t === 'Place to stay' && spot.t && !near ? spot.t : s.t };
  }
  return { ...s, p: null, near: false };
}

export type Page = { name: string; address: string; image: string; at: [number, number] | null; price: { amount: string; currency: string; label: string } | null };
/** What a page says about itself. Our server reads it, since a browser may not. Null when the site won't say. */
export async function readLink(url: string): Promise<Page | null> {
  if (!supabase || !useAuth.getState().session) return null;
  const { data, error } = await supabase.functions.invoke('share', { body: { do: 'look', url } });
  if (error) return null;
  const d = (data ?? {}) as Partial<Page>;
  const name = clean(d.name ?? '', 120);
  return name ? { name, address: clean(d.address ?? '', 200), image: isPicture(d.image ?? '') ? d.image! : '', at: d.at ?? null, price: d.price && d.price.currency in CURRENCIES && !isBad(String(d.price.amount)) ? { amount: String(d.price.amount), currency: d.price.currency, label: clean(String(d.price.label ?? ''), 40) } : null } : null;
}
/** Why a link has only its name: said once, after trying. */
export const noDetails = () => (!useAuth.getState().session ? 'Sign in to add the name and photo from a link.' : "That site doesn't let apps read it. Open the page to copy the address and price.");

/** A place with what its booking page says. Null when the page says nothing. */
export async function readBooking(s: Stay): Promise<Stay | null> {
  const d = s.l ? await readLink(s.l) : null;
  if (!d) return null;
  const t = typeOf(d.name);
  return { ...s, n: d.name, a: s.a || d.address, i: d.image, t: s.t !== 'Place to stay' || t === 'Place to stay' ? s.t : t, p: d.at ?? s.p, near: d.at ? false : s.near };
}
