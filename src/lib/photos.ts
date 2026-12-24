/* Photos in a note: what the note itself keeps about each one. The picture files live elsewhere (see store/photos.ts). */

export const FRAMES = [['tape', 'Taped print'], ['round', 'Rounded'], ['full', 'Full width']] as const;
export type Frame = (typeof FRAMES)[number][0];
export type Photo = { id: string; /** the picture's size in pixels */ w: number; h: number; frame: Frame; caption?: string };

export const MAX_PHOTOS = 10;
export const MAX_SIDE = 1600;
export const MAX_CAPTION = 120;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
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
    out.push({ id: p.id, w: side(p.w), h: side(p.h), frame: FRAMES.some(([f]) => f === p.frame) ? p.frame! : 'tape', ...(caption.trim() ? { caption } : null) });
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
