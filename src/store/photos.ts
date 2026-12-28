import { Platform } from 'react-native';
import { create } from 'zustand';
import { MAX_PHOTOS, photoProblem, type Photo, type Spot } from '../lib/photos';
import { shrinkPhoto } from '../lib/shrinkPhoto';
import { supabase } from '../lib/supabase';
import { uuid } from './storage';
import { useAuth } from './auth';
import { useNotes } from './notes';
import { useUI } from './ui';

/*
 * The picture files of photos in notes. Our server decides who may upload or see what and signs it; the files go
 * straight between this browser and Cloudinary. Links are kept in memory only.
 */

type State = {
  /** photo ID → where to load it from */
  links: Record<string, string>;
  /** note ID → how many are being added to it */
  adding: Record<string, number>;
  /** the photo shown large */
  viewing: { note: string; id: string } | null;
};
export const usePhotos = create<State>()(() => ({ links: {}, adding: {}, viewing: null }));

/** Adding photos needs a browser (for now) and somewhere to keep them. */
export const canPhoto = Platform.OS === 'web' && !!supabase;

const me = () => useAuth.getState().session?.user.id ?? null;
const say = (message: string) => useUI.getState().showToast({ message });

async function ask<T>(body: object): Promise<T> {
  const { data, error } = await supabase!.functions.invoke('photos', { body });
  if (!error) return data as T;
  const res = (error as { context?: unknown }).context;
  const why = res instanceof Response ? (await res.json().catch(() => null) as { error?: string } | null)?.error : null;
  throw new Error(why ?? 'offline');
}

const wanted = new Set<string>();
let asking = false;
/** Gets links for photos that don't have one yet, many at a time. */
export function needLinks(ids: string[]) {
  if (!supabase || !me()) return;
  for (const id of ids) if (!usePhotos.getState().links[id]) wanted.add(id);
  if (!wanted.size || asking) return;
  asking = true;
  setTimeout(() => {
    const batch = [...wanted].slice(0, 200);
    batch.forEach((id) => wanted.delete(id));
    const who = me();
    ask<{ links: Record<string, string> }>({ do: 'view', ids: batch })
      .then(({ links }) => { if (me() === who) usePhotos.setState((s) => ({ links: { ...links, ...s.links } })); })
      .catch(() => { /* the frame says it couldn't load, and offers to try again */ })
      .finally(() => { asking = false; if (wanted.size) needLinks([]); });
  }, 0);
}
/** Drops a link that didn't work and asks for a new one. */
export function retryLink(id: string) {
  usePhotos.setState((s) => { const links = { ...s.links }; delete links[id]; return { links }; });
  needLinks([id]);
}

const count = (note: string, by: number) => usePhotos.setState((s) => ({ adding: { ...s.adding, [note]: Math.max(0, (s.adding[note] ?? 0) + by) } }));

async function addOne(note: string, file: Blob, at?: Spot) {
  const who = me();
  const { blob, w, h } = await shrinkPhoto(file);
  const id = uuid();
  const { url, form } = await ask<{ url: string; form: Record<string, string> }>({ do: 'upload', id });
  const body = new FormData();
  for (const [k, v] of Object.entries(form)) body.append(k, v);
  body.append('file', blob, 'photo.jpg');
  const res = await fetch(url, { method: 'POST', body });
  if (!res.ok) throw new Error('upload');
  if (me() !== who) return; // signed out meanwhile: the nightly clear-up removes it
  usePhotos.setState((s) => ({ links: { ...s.links, [id]: URL.createObjectURL(blob) } }));
  useNotes.getState().addPhoto(note, { id, w, h, frame: 'tape', ...(at ? { at } : null) });
}

/** Adds pictures to a note, one after another. With a place, the first one gets it if it's free; the rest go to the gallery. */
export async function addPhotos(note: string, files: Blob[], at?: Spot) {
  if (!files.length) return;
  if (!me()) {
    useUI.getState().showToast({ message: 'Photos are kept in your account. Sign in to add one.', action: { label: 'Sign in', run: () => useAuth.getState().openAccount() } });
    return;
  }
  const n = useNotes.getState().notes.find((x) => x.id === note);
  if (!n || n.locked) return;
  const room = MAX_PHOTOS - (n.photos?.length ?? 0) - (usePhotos.getState().adding[note] ?? 0);
  if (files.length > room) say(room > 0 ? `A note holds ${MAX_PHOTOS} photos. Adding the first ${room}.` : `A note holds ${MAX_PHOTOS} photos. Remove one to add another.`);
  const list = files.slice(0, Math.max(0, room));
  const extra = at && at !== 'g' ? list.length - (n.photos?.some((p) => p.at === at) ? 0 : 1) : 0;
  count(note, list.length);
  for (const [i, file] of list.entries()) {
    try { await addOne(note, file, at); count(note, -1); } catch (e) {
      count(note, i - list.length); // the rest would most likely fail the same way
      say(photoProblem(e instanceof Error ? e.message : ''));
      break;
    }
  }
  if (extra > 0 && files.length <= room) say(extra === 1 ? 'Each section shows one photo, so the extra one goes in the gallery.' : 'Each section shows one photo, so the extra ones go in the gallery.');
  // a new note closed while its photo was on its way, with nothing to show for it
  if (useNotes.getState().editingId !== note) useNotes.getState().pruneEmpty(note);
}

/** Opens the photo picker (on phones it offers the camera too). */
export function pickPhotos(note: string, at?: Spot) {
  if (!me()) { void addPhotos(note, [new Blob()]); return; }
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.multiple = true;
  input.style.display = 'none';
  const done = () => input.remove();
  input.onchange = () => { void addPhotos(note, [...(input.files ?? [])], at); done(); };
  input.oncancel = done;
  document.body.append(input); // Safari ignores a picker that isn't on the page
  input.click();
}

/** Takes a photo out of its note, with a moment to change your mind. The file goes a couple of nights later. */
export function removePhoto(note: string, photo: Photo) {
  const list = useNotes.getState().notes.find((n) => n.id === note)?.photos ?? [];
  const at = list.findIndex((p) => p.id === photo.id);
  if (at < 0) return;
  useNotes.getState().setPhotos(note, list.filter((p) => p.id !== photo.id));
  useUI.getState().showToast({ message: 'Photo removed', action: { label: 'Undo', run: () => {
    const now = useNotes.getState().notes.find((n) => n.id === note)?.photos ?? [];
    if (!now.some((p) => p.id === photo.id)) useNotes.getState().setPhotos(note, [...now.slice(0, at), photo, ...now.slice(at)]);
  } } });
}

/** Signing out: nothing of the last person's pictures stays. */
export function clearPhotos() {
  for (const link of Object.values(usePhotos.getState().links)) if (link.startsWith('blob:')) URL.revokeObjectURL(link);
  wanted.clear();
  usePhotos.setState({ links: {}, viewing: null });
}
