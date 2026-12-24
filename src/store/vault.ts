import { AppState } from 'react-native';
import { create } from 'zustand';
import {
  canLock, createKey, envelopes, openWithPassword, resetPassword, seal, unseal, withStray, type Envelope, type Locked, type Secret,
} from '../lib/noteLock';
import { flushPersisted } from './persist';
import { useNotes, type Note } from './notes';
import { useUI } from './ui';

/*
 * Locked notes while the app is open. The password's key and the readable text live only in this file's memory: they're
 * never saved, and they go when the person taps Lock now, starts the screen saver, signs out, or is away for 5 minutes.
 * What's saved and synced is always the encrypted note.
 */

const AWAY = 5 * 60_000;

type VaultState = {
  /** the names of the notes keys that are open */
  open: string[];
  /** what the open locked notes say, by note */
  plain: Record<string, Secret>;
  /** the note being locked: the sheet asks for a password first */
  locking: string | null;
};
export const useVault = create<VaultState>()(() => ({ open: [], plain: {}, locking: null }));

const keys = new Map<string, CryptoKey>();
/** the encrypted text each entry in `plain` belongs to, to notice when a note changed somewhere else */
const shown = new Map<string, string>();
/** edits still being encrypted, one line per note */
const writing = new Map<string, Promise<void>>();

const note = (id: string) => useNotes.getState().notes.find((n) => n.id === id);
const patch = (id: string, p: Partial<Note>, edited = false) => {
  const now = Date.now();
  useNotes.setState((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...p, changedAt: now, ...(edited ? { updatedAt: now } : null) } : n)) }));
};
const show = (id: string, secret: Secret, locked: Locked) => {
  shown.set(id, locked.d);
  useVault.setState((s) => ({ plain: { ...s.plain, [id]: secret } }));
};
const hide = (id: string) => {
  shown.delete(id);
  useVault.setState((s) => { const plain = { ...s.plain }; delete plain[id]; return { plain }; });
};

/** Decrypts one note, if its key is open. */
async function reveal(id: string) {
  const n = note(id);
  const key = n?.locked && keys.get(n.locked.kid);
  if (!n?.locked || !key || shown.get(id) === n.locked.d || writing.has(id)) return;
  const { locked } = n;
  const secret = await unseal(key, locked);
  // locked again, or edited, while this was being worked out
  if (!secret || keys.get(locked.kid) !== key || note(id)?.locked?.d !== locked.d || writing.has(id)) return;
  show(id, secret, locked);
  if (n.body || n.calc?.length) edit(id, withStray(secret, n));
}

/** Saves a change to an open locked note: on screen at once, encrypted a moment later. */
export function edit(id: string, change: Partial<Secret>) {
  const before = useVault.getState().plain[id];
  if (!before) return;
  useVault.setState((s) => ({ plain: { ...s.plain, [id]: { ...before, ...change } } }));
  const job = (writing.get(id) ?? Promise.resolve()).then(async () => {
    if (writing.get(id) !== job) return; // a newer edit is right behind and has everything
    const n = note(id);
    const key = n?.locked && keys.get(n.locked.kid);
    const secret = useVault.getState().plain[id];
    if (!n?.locked || !key || !secret) return;
    const locked = await seal(key, n.locked, secret);
    // the password may have changed meanwhile: keep the newest one
    const env = envelopes([{ locked }, { locked: note(id)?.locked }])[0];
    shown.set(id, locked.d);
    patch(id, { locked: { ...locked, ...env }, body: '', format: null, calc: null, form: null }, true);
  }).finally(() => { if (writing.get(id) === job) writing.delete(id); });
  writing.set(id, job);
}

const written = async () => { while (writing.size) await Promise.all(writing.values()); };

/** Forgets the keys and the readable text. */
export function forgetKeys() {
  keys.clear(); shown.clear();
  useVault.setState({ open: [], plain: {}, locking: null });
}
/** Locks everything again, once the last edit is safely encrypted. */
export async function lockNow() {
  if (!keys.size) return;
  await written();
  flushPersisted();
  forgetKeys();
}

const opened = (kid: string, key: CryptoKey) => {
  keys.set(kid, key);
  lastTouch = Date.now();
  useVault.setState((s) => ({ open: [...s.open.filter((k) => k !== kid), kid] }));
};

/** Is there a password already, and is it open? */
export const passwordFor = (notes: Note[], open: string[]): 'none' | 'closed' | 'open' => {
  const all = envelopes(notes);
  return !all.length ? 'none' : all.some((e) => open.includes(e.kid)) ? 'open' : 'closed';
};

/** Tries the password on every notes key (normally there's one). `id`: the note that has to open. */
export async function unlock(password: string, id?: string): Promise<boolean> {
  const all = envelopes(useNotes.getState().notes);
  const got = await Promise.all(all.map(async (e) => ({ kid: e.kid, key: await openWithPassword(e, password) })));
  for (const { kid, key } of got) if (key) opened(kid, key);
  const kid = id && note(id)?.locked?.kid;
  if (kid) await reveal(id);
  return kid ? keys.has(kid) : got.some((g) => g.key);
}

type Prepared = { env: Envelope; key: CryptoKey; code: string };
/** First locked note: makes the key and the recovery code. Nothing changes until `lockNote` is called with it. */
export const prepare = (password: string): Promise<Prepared> => createKey(password);

/** Locks a note, with a key just made or the one that's open. */
export async function lockNote(id: string, made?: Prepared): Promise<boolean> {
  const all = envelopes(useNotes.getState().notes);
  const env = made?.env ?? all.find((e) => keys.has(e.kid));
  const key = made?.key ?? (env && keys.get(env.kid));
  const n = note(id);
  if (!env || !key || !n || n.locked || n.photos?.length) return false; // photos can't be encrypted yet
  const locked = await seal(key, env, { body: n.body, format: n.format ?? null, calc: n.calc, form: n.form ?? null });
  const now = note(id);
  if (!now) return false;
  if (now.photos?.length) return false;
  if (now.body !== n.body || now.format !== n.format || now.form !== n.form) return lockNote(id, made); // it changed while being encrypted
  // an untitled empty-looking note would be thrown away by app versions that don't know about locks
  patch(id, { locked, title: now.title.trim() ? now.title : 'Locked note', body: '', format: null, calc: null, form: null });
  // reminders already scheduled on a phone quote the text
  if (now.reminder && !now.fired) useNotes.getState().setReminder(id, now.reminder);
  if (made) opened(env.kid, key);
  flushPersisted();
  return true;
}

/** Turns a locked note back into an ordinary one. */
export async function removeLock(id: string): Promise<boolean> {
  await written();
  const secret = useVault.getState().plain[id];
  if (!secret || !note(id)?.locked) return false;
  patch(id, { locked: null, ...secret });
  hide(id);
  return true;
}

/** Works out a new password from the recovery code; null when the code is wrong. Nothing changes until `finishReset`. */
export async function prepareReset(id: string, code: string, password: string): Promise<Prepared | null> {
  const kid = note(id)?.locked?.kid;
  const all = envelopes(useNotes.getState().notes);
  const env = all.find((e) => e.kid === kid);
  return env ? resetPassword(env, code, password) : null;
}

/** Puts the new password on every locked note and opens them. The old password and code stop working. */
export async function finishReset(id: string, { env, key }: Prepared) {
  await written();
  const now = Date.now();
  useNotes.setState((s) => ({ notes: s.notes.map((n) => (n.locked?.kid === env.kid ? { ...n, locked: { ...n.locked, ...env }, changedAt: now } : n)) }));
  flushPersisted();
  opened(env.kid, key);
  await reveal(id);
}

// ---- Locking again by itself -------------------------------------------------------------------------------------

let lastTouch = Date.now();
const touched = () => { lastTouch = Date.now(); };
const checkAway = () => { if (keys.size && Date.now() - lastTouch >= AWAY) void lockNow(); };

if (canLock()) {
  // a locked note opened, or changed in another tab or on another device
  useNotes.subscribe((s, p) => {
    if (!keys.size || s.notes === p.notes) return;
    for (const id of shown.keys()) if (!s.notes.find((n) => n.id === id)?.locked) hide(id);
    if (s.editingId) void reveal(s.editingId);
  });
  useNotes.subscribe((s, p) => { if (keys.size && s.editingId && s.editingId !== p.editingId) void reveal(s.editingId); });
  useUI.subscribe((s, p) => { if ((s.saver && !p.saver) || (s.locked && !p.locked)) void lockNow(); });
  setInterval(checkAway, 10_000);
  if (process.env.EXPO_OS === 'web' && typeof window !== 'undefined') {
    for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) window.addEventListener(e, touched, { capture: true, passive: true });
    // a sleeping tab's timer runs late: check before anything shows
    document.addEventListener('visibilitychange', checkAway);
  } else AppState.addEventListener('change', checkAway);
}
