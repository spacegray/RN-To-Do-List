/*
 * Sharing a copy of an itinerary or a split bill. The owner (signed in) makes and stops invitations; an invited person
 * needs only their own link, whose long random token is what lets them in. Everything is kept by the database functions
 * in the shared_docs migration, which nobody else may call. Function secrets: RESEND_API_KEY, and Cloudinary's three.
 */
import { EMOJI, isSpot, MAX_COMMENT, photosIn, readCopy, readGuests, words, type Copy } from './copy.ts';
import { inviteEmail } from './email.ts';
import { readLook, readPage } from './look.ts';
import { isId, viewUrl } from '../photos/cloudinary.ts';

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void; resolveDns(host: string, type: 'A' | 'AAAA'): Promise<string[]> };

const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function rpc<T>(name: string, args: object): Promise<T> {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  return (res.status === 204 ? null : await res.json()) as T;
}

/** Who is asking, checked with the sign-in service. */
async function whoIs(req: Request): Promise<string | null> {
  const auth = req.headers.get('authorization') ?? '';
  if (!auth) return null;
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { apikey: env('SUPABASE_ANON_KEY'), Authorization: auth } });
  const id = res.ok ? (await res.json())?.id : null;
  return isId(id) ? id : null;
}

const isToken = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const net = {
  fetch,
  resolve: async (host: string) => {
    const got = await Promise.allSettled([Deno.resolveDns(host, 'A'), Deno.resolveDns(host, 'AAAA')]);
    return got.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
  },
};

type Ask = Record<string, unknown> & { do?: string };
type Sending = { id: string; name: string; email: string; token: string; tries: number };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'no' });
  const text = await req.text().catch(() => '');
  if (text.length > 300_000) return reply(413, { error: 'big' });
  let ask: Ask;
  try { ask = JSON.parse(text) ?? {}; } catch { return reply(400, { error: 'bad request' }); }

  try {
    // ---- Invited people: their link is their key
    if (ask.do === 'open' || ask.do === 'comment' || ask.do === 'react' || ask.do === 'unsay' || ask.do === 'mute') {
      if (!isToken(ask.token)) return reply(404, { error: 'gone' });
      const token = ask.token;
      if (ask.do === 'mute') { await rpc('share_mute', { p_token: token }); return reply(200, { ok: true }); }
      if (ask.do === 'open') {
        const got = await rpc<{ copy: unknown; owner: string; name: string; row: number; replies: unknown; updated_at: string } | null>('share_open', { p_token: token });
        const copy: Copy | null = got ? readCopy(got.copy) : null;
        if (!got || !copy) return reply(404, { error: 'gone' });
        const account = { cloud: env('CLOUDINARY_CLOUD'), key: env('CLOUDINARY_KEY'), secret: env('CLOUDINARY_SECRET') };
        const links = account.cloud && account.secret ? Object.fromEntries(await Promise.all(photosIn(copy).map(async (id) => [id, await viewUrl(account, got.owner, id, env('CLOUDINARY_CDN') || undefined)]))) : {};
        return reply(200, { copy, me: { name: got.name, row: got.row }, replies: got.replies, updatedAt: got.updated_at, links }); // never the owner's ID
      }
      const said = await say(ask, { p_token: token, p_user: null, p_note: null });
      return said;
    }

    // ---- The owner
    const user = await whoIs(req);
    if (!user) return reply(401, { error: 'signin' });

    if (ask.do === 'look') {
      if (await rpc('share_claim_look', { p_user: user })) return reply(429, { error: 'today' });
      const html = await readPage(ask.url, net).catch(() => null);
      const got = html ? readLook(html, String(ask.url)) : null;
      return got ? reply(200, got) : reply(200, {});
    }
    if (!isId(ask.note)) return reply(400, { error: 'bad request' });
    const note = ask.note;
    if (ask.do === 'mine') return reply(200, await rpc('share_mine', { p_user: user, p_note: note }));
    if (ask.do === 'stop') { await rpc('share_stop', { p_user: user, p_note: note }); return reply(200, { ok: true }); }
    if (ask.do === 'host-comment' || ask.do === 'host-react' || ask.do === 'host-unsay') return await say({ ...ask, do: ask.do.slice(5) }, { p_token: null, p_user: user, p_note: note });
    if (ask.do === 'send') {
      const copy = readCopy(ask.copy);
      const guests = readGuests(ask.guests);
      if (!copy || !guests.length) return reply(400, { error: 'bad request' });
      const saved = await rpc<string | null>('share_save', { p_user: user, p_note: note, p_copy: copy, p_guests: guests.map((g) => ({ row_no: g.row, name: g.name, email: g.email })) });
      if (saved) return reply(saved === 'sync' ? 409 : 429, { error: saved });
      const rows = (Array.isArray(ask.email) ? ask.email : []).filter((x): x is number => Number.isInteger(x)).slice(0, 20);
      const key = env('RESEND_API_KEY');
      const failed: string[] = [];
      let sent = 0;
      let why = '';
      if (rows.length && !key) why = 'email';
      else if (rows.length) {
        const { list, limit } = await rpc<{ list: Sending[]; limit: string | null }>('share_claim_invites', { p_user: user, p_note: note, p_rows: rows });
        why = limit ?? '';
        for (const [i, g] of list.entries()) {
          if (i) await new Promise((ok) => setTimeout(ok, 600)); // Resend's free plan allows two a second
          const { subject, html, text: words_ } = inviteEmail({ host: copy.host, name: g.name, title: copy.title, kind: copy.kind, token: g.token });
          const res = await fetch(`${env('RESEND_URL') || 'https://api.resend.com'}/emails`, {
            method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `invite-${g.id}-${g.tries}` },
            body: JSON.stringify({ from: 'Plan & Figure <invites@planandfigure.com>', reply_to: 'support@planandfigure.com', to: [g.email], subject, html, text: words_ }),
          }).catch(() => null);
          if (res?.ok) { sent++; await rpc('share_invited', { p_guest: g.id }); } else { failed.push(g.name); console.error('invite failed', res?.status ?? 'offline'); } // never who it was for
        }
      }
      return reply(200, { sent, failed, limit: why, ...(await rpc<object>('share_mine', { p_user: user, p_note: note })) });
    }
    return reply(400, { error: 'bad request' });
  } catch (e) {
    console.error('share failed', e instanceof Error ? e.message : 'unknown'); // never whose it was
    return reply(500, { error: 'failed' });
  }

  /** A comment or a reaction, from an invited person or the owner. */
  async function say(a: Ask, who: { p_token: string | null; p_user: string | null; p_note: string | null }): Promise<Response> {
    let why: string | null;
    if (a.do === 'unsay') {
      if (!isId(a.id)) return reply(400, { error: 'bad request' });
      why = await rpc('share_unsay', { ...who, p_id: a.id });
    } else {
      if (!isSpot(a.spot)) return reply(400, { error: 'bad request' });
      const body = a.do === 'comment' ? words(a.body, MAX_COMMENT, true) : '';
      const emoji = a.do === 'react' ? EMOJI.find((x) => x === a.emoji) ?? '' : '';
      if (!body && !emoji) return reply(400, { error: 'bad request' });
      why = await rpc('share_say', { ...who, p_spot: a.spot, p_about: words(a.about, 80), p_body: body, p_emoji: emoji });
    }
    if (why) return reply(why === 'gone' ? 404 : 429, { error: why });
    return reply(200, { replies: await rpc('share_replies_for', who) });
  }
});
