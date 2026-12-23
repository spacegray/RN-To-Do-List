/*
 * Sends due email reminders. The database calls this (kick_email_reminders, every minute, only when something is due)
 * with a shared secret; nobody else can. Function secrets: REMINDERS_SECRET and RESEND_API_KEY.
 */
import { reminderEmail, type Reminder } from './email.ts';

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void };

const env = (k: string) => Deno.env.get(k) ?? '';
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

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

Deno.serve(async (req) => {
  const secret = env('REMINDERS_SECRET');
  if (req.method !== 'POST' || !secret || !(await same(req.headers.get('x-reminders-secret') ?? '', secret))) return reply(401, { error: 'no' });
  const key = env('RESEND_API_KEY');
  if (!key) return reply(503, { error: 'RESEND_API_KEY is not set' }); // before claiming, so no attempt is used up

  const due = await rpc('claim_email_reminders', {}) as (Reminder & { send_at: string; email: string })[];
  let sent = 0;
  for (const r of due) {
    const { subject, html, text } = reminderEmail(r);
    try {
      const res = await fetch(`${env('RESEND_URL') || 'https://api.resend.com'}/emails`, {
        method: 'POST',
        // the same reminder always carries the same key, so a retry can't reach the person twice
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `reminder-${r.task_id}-${Date.parse(r.send_at)}` },
        body: JSON.stringify({ from: 'Plan & Figure <reminders@planandfigure.com>', reply_to: 'support@planandfigure.com', to: [r.email], subject, html, text }),
      });
      if (!res.ok) { console.error('send failed', res.status); continue; } // status only: never the address or the task
      await rpc('finish_email_reminder', { p_task: r.task_id, p_send_at: r.send_at });
      sent++;
    } catch (e) { console.error('send failed', e instanceof Error ? e.name : 'unknown'); }
    await new Promise((ok) => setTimeout(ok, 600)); // Resend's free plan allows two a second
  }
  return reply(200, { due: due.length, sent });
});
