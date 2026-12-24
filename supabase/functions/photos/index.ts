/*
 * Photos in notes. Signed-in people ask it for permission to upload one photo, or for links to their own photos; the
 * picture itself goes straight between their browser and Cloudinary. The database asks it nightly to delete files no
 * note uses any more. Function secrets: CLOUDINARY_CLOUD, CLOUDINARY_KEY, CLOUDINARY_SECRET (and REMINDERS_SECRET).
 */
import { destroyForm, isId, uploadForm, viewUrl } from './cloudinary.ts';

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void };

const env = (k: string) => (Deno.env.get(k) ?? '').trim();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Compares hashes, so the time taken gives nothing away. */
async function same(a: string, b: string) {
  const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

async function rpc(name: string, args: object) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${name} ${res.status}`);
  return res.status === 204 ? null : res.json();
}

/** Who is asking, checked with the sign-in service (so a signed-out session stops working too). */
async function whoIs(req: Request): Promise<string | null> {
  const auth = req.headers.get('authorization') ?? '';
  if (!auth) return null;
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { apikey: env('SUPABASE_ANON_KEY'), Authorization: auth } });
  const id = res.ok ? (await res.json())?.id : null;
  return isId(id) ? id : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'no' });
  const account = { cloud: env('CLOUDINARY_CLOUD'), key: env('CLOUDINARY_KEY'), secret: env('CLOUDINARY_SECRET') };
  const ready = !!(account.cloud && account.key && account.secret);
  const api = `${env('CLOUDINARY_API') || 'https://api.cloudinary.com'}/v1_1/${account.cloud}/image`;
  const ask = await req.json().catch(() => null) as { do?: string; id?: unknown; ids?: unknown } | null;

  try {
    if (ask?.do === 'clean') {
      const secret = env('REMINDERS_SECRET');
      if (!secret || !(await same(req.headers.get('x-reminders-secret') ?? '', secret))) return reply(401, { error: 'no' });
      if (!ready) return reply(503, { error: 'not set up' });
      const gone: string[] = [];
      for (const f of await rpc('unused_photos', {}) as { id: string; user_id: string }[]) {
        const res = await fetch(`${api}/destroy`, { method: 'POST', body: new URLSearchParams(await destroyForm(account, f.user_id, f.id)) });
        const said = res.ok ? (await res.json())?.result : '';
        // "not found": it was never uploaded, or is already gone. Anything else is tried again next time.
        if (said === 'ok' || said === 'not found') gone.push(f.id); else console.error('delete failed', res.status);
      }
      if (gone.length) await rpc('forget_photos', { p_ids: gone });
      return reply(200, { deleted: gone.length });
    }

    const user = await whoIs(req);
    if (!user) return reply(401, { error: 'signin' });
    if (!ready) return reply(503, { error: 'not set up' });

    if (ask?.do === 'upload' && isId(ask.id)) {
      const limit = await rpc('claim_photo', { p_user: user, p_id: ask.id });
      if (limit) return reply(429, { error: limit });
      return reply(200, { url: `${api}/upload`, form: await uploadForm(account, user, ask.id) });
    }
    if (ask?.do === 'view' && Array.isArray(ask.ids) && ask.ids.length <= 200 && ask.ids.every(isId)) {
      const base = env('CLOUDINARY_CDN') || undefined;
      const links = await Promise.all((ask.ids as string[]).map(async (id) => [id, await viewUrl(account, user, id, base)]));
      return reply(200, { links: Object.fromEntries(links) });
    }
    return reply(400, { error: 'bad request' });
  } catch (e) {
    console.error('photos failed', e instanceof Error ? e.message : 'unknown'); // never whose photo it was
    return reply(500, { error: 'failed' });
  }
});
