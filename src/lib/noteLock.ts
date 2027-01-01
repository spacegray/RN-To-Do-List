/*
 * Locked notes: encrypted on the device, so neither the database nor anyone reading it can see what they say.
 *
 * One random key (AES-256-GCM) encrypts every locked note. That key is itself encrypted twice: once with a key made from
 * the person's password (PBKDF2), once with a key made from their recovery code. Both wrapped copies travel with every
 * locked note, so any device can open them and there's no separate record that could go missing. Choosing a new password
 * only re-wraps the key; the notes stay as they are.
 *
 * Web Crypto only (browsers on https, and Node for the tests). No React Native imports.
 */

import { readFormat, type NoteFormat } from './noteFormat.ts';
import { isBlank, keepForm, setNotes, withText, type NoteForm } from './noteForm.ts';

/** What a locked note hides. The title stays readable. */
export type Secret = { body: string; format: NoteFormat | null; calc: { expr: string; result: string }[] | null; form?: NoteForm | null };
/** The notes key, encrypted: salt, rounds, nonce, wrapped key (base64). */
export type Wrapped = { s: string; n: number; iv: string; k: string };
/** `kid` names the notes key; `at` says when the password was chosen, and the newest one counts. */
export type Envelope = { kid: string; at: number; pw: Wrapped; rc: Wrapped };
export type Locked = Envelope & { v: 1; iv: string; d: string };

export const MIN_PASSWORD = 8;
const PASSWORD_ROUNDS = 600_000; // OWASP's figure for PBKDF2-SHA256
const CODE_ROUNDS = 10_000; // the code is 120 random bits, so it can't be guessed anyway
const MAX_ROUNDS = 5_000_000;

export const canLock = () => typeof globalThis.crypto?.subtle?.deriveKey === 'function';

type Bytes = Uint8Array<ArrayBuffer>;
const random = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));
const utf8 = (s: string) => new TextEncoder().encode(s) as Bytes;
function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
const fromBase64 = (s: string): Bytes => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// ---- Recovery code -----------------------------------------------------------------------------------------------

const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O or U, which are easy to misread
const CODE_LENGTH = 24;

/** Six groups of four, like K7MP-3XWD-…: 120 random bits. */
export const newCode = () => [...random(CODE_LENGTH)].map((b) => LETTERS[b & 31]).join('').replace(/.{4}(?=.)/g, '$&-');

/** The code as it was made, however it was typed: any case, with or without dashes, O for 0 and I or L for 1. */
export function cleanCode(typed: string): string | null {
  const s = typed.toUpperCase().replace(/[\s\u2010-\u2015-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return s.length === CODE_LENGTH && [...s].every((c) => LETTERS.includes(c)) ? s : null;
}

// ---- Keys --------------------------------------------------------------------------------------------------------

async function deriveKey(secret: string, salt: Bytes, rounds: number) {
  const base = await crypto.subtle.importKey('raw', utf8(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function wrap(raw: Bytes, secret: string, rounds: number): Promise<Wrapped> {
  const salt = random(16);
  const iv = random(12);
  const k = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(secret, salt, rounds), raw);
  return { s: toBase64(salt), n: rounds, iv: toBase64(iv), k: toBase64(new Uint8Array(k)) };
}

/** The notes key, or null when the password or code is wrong. */
async function unwrap(w: Wrapped, secret: string): Promise<Bytes | null> {
  try {
    const kek = await deriveKey(secret, fromBase64(w.s), w.n);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(w.iv) }, kek, fromBase64(w.k)));
  } catch { return null; }
}

const importKey = (raw: Bytes) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

async function envelope(raw: Bytes, kid: string, password: string, now: number) {
  const code = newCode();
  const [pw, rc] = await Promise.all([wrap(raw, password, PASSWORD_ROUNDS), wrap(raw, cleanCode(code)!, CODE_ROUNDS)]);
  return { env: { kid, at: now, pw, rc } as Envelope, key: await importKey(raw), code };
}

/** A new notes key, with the password chosen for it and the code to write down. */
export const createKey = (password: string, now = Date.now()) => envelope(random(32), toBase64(random(12)), password, now);

export async function openWithPassword(env: Envelope, password: string): Promise<CryptoKey | null> {
  const raw = await unwrap(env.pw, password);
  return raw && importKey(raw);
}

/** Forgot the password: the code opens the same key, which then gets a new password and a new code. */
export async function resetPassword(env: Envelope, code: string, password: string, now = Date.now()) {
  const clean = cleanCode(code);
  const raw = clean && (await unwrap(env.rc, clean));
  return raw ? envelope(raw, env.kid, password, Math.max(now, env.at + 1)) : null;
}

// ---- Notes -------------------------------------------------------------------------------------------------------

export const envelopeOf = ({ kid, at, pw, rc }: Envelope): Envelope => ({ kid, at, pw, rc });

export async function seal(key: CryptoKey, env: Envelope, secret: Secret): Promise<Locked> {
  const iv = random(12);
  const d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf8(JSON.stringify(secret)));
  return { v: 1, ...envelopeOf(env), iv: toBase64(iv), d: toBase64(new Uint8Array(d)) };
}

/** What the note says, or null if this key doesn't open it. */
export async function unseal(key: CryptoKey, locked: Locked): Promise<Secret | null> {
  try {
    const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(locked.iv) }, key, fromBase64(locked.d));
    const s = JSON.parse(new TextDecoder().decode(text)) as Partial<Secret>;
    const body = typeof s.body === 'string' ? s.body : '';
    return { body, format: readFormat(s.format, body), calc: Array.isArray(s.calc) ? s.calc : null, form: keepForm(s.form, body) };
  } catch { return null; }
}

const rec = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const isWrapped = (v: unknown) => {
  const w = rec(v);
  return !!w && [w.s, w.iv, w.k].every((x) => typeof x === 'string') && Number.isInteger(w.n) && (w.n as number) > 0 && (w.n as number) <= MAX_ROUNDS;
};
/** A locked note as saved, checked. Null for an ordinary note. */
export function readLocked(raw: unknown): Locked | null {
  const r = rec(raw);
  return r && r.v === 1 && typeof r.kid === 'string' && typeof r.at === 'number' && typeof r.iv === 'string' && typeof r.d === 'string' && isWrapped(r.pw) && isWrapped(r.rc)
    ? (raw as Locked) : null;
}

/** The current password for each notes key: the newest envelope found on any locked note. Newest first. */
export function envelopes(notes: { locked?: Locked | null }[]): Envelope[] {
  const best = new Map<string, Envelope>();
  for (const { locked } of notes) if (locked && locked.at > (best.get(locked.kid)?.at ?? -Infinity)) best.set(locked.kid, envelopeOf(locked));
  return [...best.values()].sort((a, b) => b.at - a.at);
}

/** An app version that doesn't know about locks may have added text beside the locked text: keep both. */
export function withStray(secret: Secret, stray: { body: string; calc: Secret['calc'] }): Secret {
  if (!stray.body && !stray.calc?.length) return secret;
  const calc = [...(secret.calc ?? []), ...(stray.calc ?? [])];
  // a template keeps its boxes: the extra text goes under Notes
  if (secret.form && !isBlank(secret.form) && stray.body) return { format: null, calc: calc.length ? calc : null, ...withText(setNotes(secret.form, [secret.form.notes, stray.body].filter(Boolean).join('\n\n'))) };
  const body = [secret.body, stray.body].filter(Boolean).join('\n\n');
  // formatting is tied to the exact text, so it's re-stamped only when the text didn't change
  return { body, format: stray.body ? null : secret.format, calc, form: secret.form ?? null };
}
