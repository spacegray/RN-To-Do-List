import { create } from 'zustand';
import type { Copy, Guest, Reply } from '../../supabase/functions/share/copy.ts';
import { supabase } from '../lib/supabase';
import { useAuth } from './auth';
import { finishSync } from './sync';

/* Inviting people to a copy of a doc, and what they say about it. The server keeps it all; nothing is saved on this device. */

export type Invited = { row: number; name: string; email: string; token: string; invitedAt: string | null; openedAt: string | null };
export type Mine = { updatedAt: string | null; guests: Invited[]; replies: Reply[] };
export type Opened = { copy: Copy; me: { name: string; row: number }; replies: Reply[]; updatedAt: string; links: Record<string, string> };

type State = { /** note ID → who it's shared with */ mine: Record<string, Mine>; /** the invite sheet is open for this note */ inviting: string | null };
export const useShare = create<State>()(() => ({ mine: {}, inviting: null }));

export async function call<T>(body: object): Promise<T> {
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.functions.invoke('share', { body });
  if (!error) return data as T;
  const res = (error as { context?: unknown }).context;
  const said = res instanceof Response ? (await res.json().catch(() => null) as { error?: string } | null)?.error : null;
  throw new Error(said ?? 'offline');
}
export const why = (e: unknown) => {
  const w = e instanceof Error ? e.message : '';
  return ({
    signin: 'Sign in again to share this.', sync: "This doc isn't saved to your account yet. Try again in a moment.", people: 'A doc can be shared with up to 20 people.',
    gone: "This isn't shared any more.", full: 'This doc has as many comments as it can hold.', slow: "That's a lot at once. Try again in a little while.",
  } as Record<string, string>)[w] ?? "Couldn't reach Plan & Figure. Check your connection and try again.";
};

const me = () => useAuth.getState().session?.user.id ?? null;
const keep = (note: string, m: Mine) => useShare.setState((s) => ({ mine: { ...s.mine, [note]: { updatedAt: m.updatedAt, guests: m.guests, replies: m.replies } } }));

/** Who a note is shared with and what they said. Quiet when it can't be reached: the note itself is fine. */
export async function loadMine(note: string) {
  const who = me();
  if (!supabase || !who) return;
  try { const m = await call<Mine>({ do: 'mine', note }); if (me() === who && Array.isArray(m?.guests)) keep(note, m); } catch { /* shown as not shared */ }
}
/** Saves the copy, makes everyone's link, and emails the people in `email` (their rows). */
export async function sendCopy(note: string, copy: Copy, guests: Guest[], email: number[]) {
  await finishSync(); // the server only shares a note it has
  const r = await call<Mine & { sent: number; failed: string[]; limit: string }>({ do: 'send', note, copy, guests, email });
  keep(note, r);
  return r;
}
export async function stopSharing(note: string) {
  await call({ do: 'stop', note });
  useShare.setState((s) => { const mine = { ...s.mine }; delete mine[note]; return { mine }; });
}

export type Act = { do: 'comment'; spot: string; about: string; body: string } | { do: 'react'; spot: string; about: string; emoji: string } | { do: 'unsay'; id: string };
/** The owner's own comments and reactions. */
export async function hostAct(note: string, act: Act) {
  const { replies } = await call<{ replies: Reply[] }>({ ...act, do: `host-${act.do}`, note });
  useShare.setState((s) => (s.mine[note] ? { mine: { ...s.mine, [note]: { ...s.mine[note], replies } } } : s));
}
// whoever signs in next on this device doesn't see it
useAuth.subscribe((now, was) => { if (now.session?.user.id !== was.session?.user.id) useShare.setState({ mine: {}, inviting: null }); });
