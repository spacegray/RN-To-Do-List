/* Photos in a note: what the note itself keeps about each one. The picture files live elsewhere (see store/photos.ts). */

export const FRAMES = [['tape', 'Taped print'], ['round', 'Rounded'], ['full', 'Full width']] as const;
export type Frame = (typeof FRAMES)[number][0];
export type Photo = { id: string; /** the picture's size in pixels */ w: number; h: number; frame: Frame; caption?: string; /** where it sits in an itinerary or a split bill (see `arrange`) */ at?: Spot };
/** The top of the page, the people, a place to stay (s0 is the first), a day (d0) or the gallery at the end. All but the gallery hold one photo. */
export type Spot = 'top' | 'people' | 'g' | `s${number}` | `d${number}`;

export const MAX_PHOTOS = 10;
export const MAX_SIDE = 1600;
export const MAX_CAPTION = 120;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const SPOT = /^(top|people|g|[sd]\d{1,3})$/;
const side = (v: unknown) => (typeof v === 'number' && v >= 1 && v <= 10000 ? Math.round(v) : 0);

/** Photos as saved or synced, with anything unreadable left out; null when there are none. */
export function readPhotos(v: unknown): Photo[] | null {
  if (!Array.isArray(v)) return null;
  const seen = new Set<string>();
  const out: Photo[] = [];
  for (const p of v as Partial<Photo>[]) {
    if (!p || typeof p.id !== 'string' || !UUID.test(p.id) || seen.has(p.id) || !side(p.w) || !side(p.h)) continue;
    seen.add(p.id);
    // cut by whole characters: half an emoji would be refused by the database
    const caption = typeof p.caption === 'string' ? [...p.caption].slice(0, MAX_CAPTION).join('') : '';
    out.push({ id: p.id, w: side(p.w), h: side(p.h), frame: FRAMES.some(([f]) => f === p.frame) ? p.frame! : 'tape', ...(caption.trim() ? { caption } : null), ...(typeof p.at === 'string' && SPOT.test(p.at) ? { at: p.at } : null) });
    if (out.length === MAX_PHOTOS) break;
  }
  return out.length ? out : null;
}

/** The size to shrink a picture to: it keeps its shape and never grows. */
export function fit(w: number, h: number, max = MAX_SIDE): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** The shape a photo is masked to in its frame: close to its own, but never so long or tall that it takes over the page. */
export const maskRatio = (p: Pick<Photo, 'w' | 'h' | 'frame'>) => {
  const [low, high] = p.frame === 'full' ? [4 / 3, 21 / 9] : [3 / 4, 3 / 2];
  return Math.min(high, Math.max(low, p.w / p.h));
};

export const photoName = (p: Photo, i: number) => p.caption?.trim() || `Photo ${i + 1}`;

/** What to say when a photo couldn't be added; `why` is the server's reason. */
export function photoProblem(why: string): string {
  if (why === 'type') return "This picture can't be opened here. Try a JPG or PNG.";
  if (why === 'today') return "You've added a lot of photos today. Try again tomorrow.";
  if (why === 'full') return 'Your account is full: 200 photos. Remove some to add more.';
  if (why === 'closed' || why === 'not set up') return "Photos aren't available right now. Try again later.";
  if (why === 'signin') return 'Sign in again to add photos.';
  return "Couldn't add the photo. Check your connection and try again.";
}

// ---- Photos in their places ---------------------------------------------------------------------------------------

/**
 * Every photo with its place, in the order of the page. A place holds one photo, so whatever doesn't fit (or has lost
 * its place) goes to the gallery. The first photo without a place gets the top: that's how older notes start out.
 */
export function arrange(photos: Photo[] | null | undefined, spots: Spot[]): (Photo & { at: Spot })[] {
  const list = photos ?? [];
  const taken = new Map<Spot, string>();
  for (const p of list) if (p.at && p.at !== 'g' && spots.includes(p.at) && !taken.has(p.at)) taken.set(p.at, p.id);
  const first = list.find((p) => !p.at);
  if (first && !taken.has('top')) taken.set('top', first.id);
  const placed = list.map((p) => ({ ...p, at: spots.find((s) => taken.get(s) === p.id) ?? ('g' as Spot) }));
  return placed.sort((a, b) => spots.indexOf(a.at) - spots.indexOf(b.at));
}

/** Moves a photo. When the place is taken, the two trade places, so neither is lost. */
export function movePhoto(photos: Photo[] | null | undefined, spots: Spot[], id: string, to: Spot): Photo[] {
  const list = arrange(photos, spots);
  const p = list.find((x) => x.id === id);
  if (!p || p.at === to || !spots.includes(to)) return list;
  const other = to === 'g' ? undefined : list.find((x) => x.at === to);
  return arrange(list.map((x) => (x.id === id ? { ...x, at: to } : x.id === other?.id ? { ...x, at: p.at } : x)), spots);
}

type Kind = 'd' | 's';
const nth = (at: Spot | undefined, k: Kind) => (at?.[0] === k && /^\d+$/.test(at.slice(1)) ? Number(at.slice(1)) : -1);
/** A day (or a place to stay) is taken out: its photo goes to the gallery, and later ones move up. */
export const photosWithout = (photos: Photo[], k: Kind, n: number): Photo[] =>
  photos.map((p) => (nth(p.at, k) === n ? { ...p, at: 'g' as Spot } : nth(p.at, k) > n ? { ...p, at: `${k}${nth(p.at, k) - 1}` as Spot } : p));
/** It is put back, with the photo it had. */
export const photosWith = (photos: Photo[], k: Kind, n: number, had?: string): Photo[] =>
  photos.map((p) => (p.id === had ? { ...p, at: `${k}${n}` as Spot } : nth(p.at, k) >= n ? { ...p, at: `${k}${nth(p.at, k) + 1}` as Spot } : p));
