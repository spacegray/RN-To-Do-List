/*
 * Reads what a booking page says about itself: the name, address, picture and place its owner put there for sharing.
 * Only public web addresses, a few seconds and the first part of the page.
 */
export type Look = { name: string; address: string; image: string; at: [number, number] | null };

/** Addresses inside a network, which nobody outside should be able to make us open. */
export function isPrivate(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (h.includes(':')) return !/^[23]/.test(h) || /^2002:|^2001:0?:|^64:ff9b/.test(h);
  const n = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h)?.slice(1).map(Number);
  if (!n) return !h.includes('.') || /(^|\.)(localhost|local|internal|lan|home|arpa|test|example|invalid)$/.test(h);
  const [a, b] = n;
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
}
/** The address when it may be opened: https or http, the usual port, a public name and no number. */
export function openable(raw: unknown): URL | null {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
  try {
    const u = new URL(raw);
    const numeric = /^[\d.]+$/.test(u.hostname) || u.hostname.startsWith('[');
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.port && !u.username && !u.password && !numeric && !isPrivate(u.hostname) ? u : null;
  } catch { return null; }
}

type Net = { fetch: typeof fetch; resolve: (host: string) => Promise<string[]> };
const MAX = 600_000;

/** The page's HTML, following a few redirects and checking each one the same way. */
export async function readPage(raw: unknown, net: Net): Promise<string | null> {
  let url = openable(raw);
  const signal = AbortSignal.timeout(7000);
  for (let hop = 0; url && hop < 4; hop++) {
    const ips = await net.resolve(url.hostname);
    if (!ips.length || ips.some(isPrivate)) return null;
    const res = await net.fetch(url, { redirect: 'manual', signal, headers: { 'User-Agent': 'PlanAndFigure/1.0 (link preview; +https://planandfigure.com)', Accept: 'text/html', 'Accept-Language': 'en' } });
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      const to = res.headers.get('location');
      url = to ? openable(new URL(to, url).href) : null;
      continue;
    }
    if (!res.ok || !/text\/html|xhtml/.test(res.headers.get('content-type') ?? '') || !res.body) { await res.body?.cancel(); return null; }
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let size = 0;
    while (size < MAX) { const { done, value } = await reader.read(); if (done) break; parts.push(value); size += value.length; }
    await reader.cancel().catch(() => {});
    const all = new Uint8Array(size);
    let at = 0;
    for (const p of parts) { all.set(p, at); at += p.length; }
    return new TextDecoder().decode(all);
  }
  return null;
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, d, x, n) => {
  if (n) return NAMED[n.toLowerCase()] ?? m;
  const code = d ? Number(d) : parseInt(x, 16);
  return code > 31 && code < 0x110000 && !(code >= 0xd800 && code < 0xe000) ? String.fromCodePoint(code) : ' ';
}).replace(/\s+/g, ' ').trim();

function metas(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]{0,3000}>/gi)) {
    const get = (k: string) => { const m = new RegExp(`\\b${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag); return m ? m[1] ?? m[2] : ''; };
    const key = (get('property') || get('name')).toLowerCase();
    if (key && !(key in out)) out[key] = plain(get('content'));
  }
  return out;
}
const rec = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : null);
const str = (v: unknown) => (typeof v === 'string' ? plain(v) : typeof v === 'number' ? String(v) : '');
const STAYS = /hotel|motel|lodging|resort|hostel|bedandbreakfast|campground|accommodation|apartment|house|vacationrental/i;
/** The page's own description of the place, in the form search engines read. */
function described(html: string): Record<string, unknown> | null {
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try { data = JSON.parse(m[1]); } catch { continue; }
    const todo = [data];
    for (let i = 0; i < todo.length && i < 60; i++) {
      const x = todo[i];
      if (Array.isArray(x)) { todo.push(...x.slice(0, 30)); continue; }
      const r = rec(x);
      if (!r) continue;
      if (STAYS.test([r['@type']].flat().join(' '))) return r;
      if (r['@graph']) todo.push(r['@graph']);
    }
  }
  return null;
}

/** Null when the page says nothing useful, or is only a "are you a robot" page. */
export function readLook(html: string, base: string): Look | null {
  const m = metas(html);
  const d = described(html);
  const title = plain(/<title[^>]*>([^<]{0,300})/i.exec(html)?.[1] ?? '');
  // "Pavilion Hotel, Avalon | Booking.com": the site's own name isn't part of it
  const name = str(d?.name) || (m['og:title'] || title).split(/\s+[|·–—]\s+|\s+-\s+(?=[^-]*$)/)[0].replace(/^★+\s*/, '').trim();
  if (!name || /^(access denied|just a moment|attention required|robot|are you|captcha|pardon|403|404|error|page not found|sign in|log ?in)/i.test(name)) return null;
  const a = rec(d?.address);
  const street = a ? [str(a.streetAddress), str(a.addressLocality), [str(a.addressRegion), str(a.postalCode)].filter(Boolean).join(' ')].filter(Boolean) : [];
  const address = a ? [...new Set(street)].join(', ') : str(d?.address);
  const geo = rec(d?.geo);
  const lat = Number(geo?.latitude ?? m['place:location:latitude'] ?? m['og:latitude'] ?? NaN);
  const lng = Number(geo?.longitude ?? m['place:location:longitude'] ?? m['og:longitude'] ?? NaN);
  const first = [d?.image].flat()[0];
  let image = '';
  try { const src = m['og:image:secure_url'] || m['og:image'] || str(first) || str(rec(first)?.url); const u = new URL(src, base); if (src && u.protocol === 'https:' && !isPrivate(u.hostname) && u.href.length <= 1000) image = u.href; } catch { /* no picture */ }
  return { name: name.slice(0, 120), address: address.slice(0, 200), image, at: Math.abs(lat) <= 85 && Math.abs(lng) <= 180 && (lat || lng) ? [lat, lng] : null };
}
