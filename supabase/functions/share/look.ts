/*
 * Reads what a booking or activity page says about itself: its name, address, picture, place and price. What its owner
 * wrote for search engines comes first, then labeled words on the page ("Meeting point", "Adults: €59").
 * Only public web addresses, a few seconds and the first part of the page.
 */
export type Price = { amount: string; currency: string; /** who or what it's for: "Adults (13-64 years)", "From" */ label: string };
export type Look = { name: string; address: string; image: string; at: [number, number] | null; price?: Price };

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

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', pound: '£', yen: '¥', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', deg: '°', middot: '·', bull: '•' };
const MARKS: Record<string, string> = { acute: '\u0301', grave: '\u0300', uml: '\u0308', circ: '\u0302', tilde: '\u0303', cedil: '\u0327' };
const plain = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, d, x, n) => {
  const mark = n ? /^([a-z])(acute|grave|uml|circ|tilde|cedil)$/i.exec(n) : null;
  if (mark) return (mark[1] + MARKS[mark[2].toLowerCase()]).normalize('NFC');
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
const PLACES = /event|attraction|trip|tour|product|restaurant|cafe|bar|museum|park|store|spa|zoo|aquarium|business|activity|place$|service|offer/i;
type Thing = Record<string, unknown>;
const kind = (r: Thing) => [r['@type']].flat().join(' ');
/** What the page describes in the form search engines read: a place to stay first, then an activity or a business. */
function described(html: string): Thing | null {
  const found: Thing[] = [];
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try { data = JSON.parse(m[1]); } catch { continue; }
    const todo = [data];
    for (let i = 0; i < todo.length && i < 60; i++) {
      const x = todo[i];
      if (Array.isArray(x)) { todo.push(...x.slice(0, 30)); continue; }
      const r = rec(x);
      if (!r) continue;
      if (STAYS.test(kind(r)) || PLACES.test(kind(r))) found.push(r);
      if (r['@graph']) todo.push(r['@graph']);
      if (r.mainEntity) todo.push(r.mainEntity);
    }
  }
  return found.find((r) => STAYS.test(kind(r))) ?? found.find((r) => r.offers || r.address || r.location) ?? found[0] ?? null;
}

const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** "513 Crescent Ave, Avalon, CA 90704", leaving out parts the street already says. */
function addressIn(v: unknown): string {
  const a = rec([v].flat()[0]);
  if (!a) return str([v].flat()[0]);
  if (a.address) return addressIn(a.address);
  const country = str(rec(a.addressCountry)?.name ?? a.addressCountry);
  let out = str(a.streetAddress);
  const has = (part: string) => fold(out).includes(fold(part));
  const add = (part: string, by = ', ') => { if (part && !has(part)) out = out ? `${out}${by}${part}` : part; };
  add(str(a.addressLocality));
  const [region, zip] = [str(a.addressRegion), str(a.postalCode)];
  const both = [region, zip].filter((x) => x && !has(x)).join(' ');
  if (both) out = out ? `${out}, ${both}` : both;
  if (country.length > 2) add(country);
  return out;
}

/** The words people see, one line for each block. */
function linesOf(html: string): string[] {
  return html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|head|select|nav|footer)\b[\s\S]*?<\/\1>/gi, '\n')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|br|tr|td|th|dt|dd|section|article|table|address|label|option|button|header)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')
    .split('\n').map(plain).filter(Boolean).slice(0, 4000);
}
const WHERE = /^(?:meeting point|meeting place|starting point|departure point|departs from|address|our address|location|venue|where)\s*(?:[:：]\s*(.*))?$/i;
function addressOnPage(html: string, lines: string[]): string {
  const marked = plain((/<address\b[^>]*>([\s\S]{5,600}?)<\/address>/i.exec(html)?.[1] ?? '').replace(/<br\s*\/?>/gi, ', ').replace(/<[^>]+>/g, ' '));
  if (marked && marked.length <= 160 && /\d/.test(marked) && !/@|©/.test(marked)) return marked;
  for (let i = 0; i < lines.length; i++) {
    const m = WHERE.exec(lines[i]);
    if (!m) continue;
    // the place alone, not the directions after it
    const v = (m[1] || lines[i + 1] || '').split(/\s\(|(?<=[a-z]{3})\.\s/)[0].replace(/[.,;\s]+$/, '');
    if (v.length >= 4 && v.length <= 140 && /\p{Lu}/u.test(v) && !/@|https?:|\?|please|enter your|select|choose|click|email/i.test(v)) return v;
  }
  return '';
}

const SIGNS: [RegExp, string][] = [[/US\$|USD/i, 'USD'], [/A\$|AU\$|AUD/, 'AUD'], [/C\$|CA\$|CAD/, 'CAD'], [/NZ\$|NZD/, 'NZD'], [/S\$|SGD/, 'SGD'], [/HK\$|HKD/, 'HKD'], [/MX\$|MXN/, 'MXN'], [/€|EUR/i, 'EUR'], [/£|GBP/, 'GBP'], [/฿|THB|baht/i, 'THB'], [/₹|INR/, 'INR'], [/₩|KRW/, 'KRW'], [/₫|VND/, 'VND'], [/JP¥|JPY/, 'JPY'], [/CHF/, 'CHF'], [/₱|PHP/, 'PHP'], [/¥/, 'JPY']];
const DOLLARS: Record<string, string> = { au: 'AUD', ca: 'CAD', nz: 'NZD', sg: 'SGD', hk: 'HKD', mx: 'MXN' };
const SIGN = '(?:US|AU?|CA?|NZ|S|HK|MX)?\\$|[€£฿₹₩₫₱]|(?:JP)?¥|\\b(?:USD|EUR|GBP|THB|AUD|CAD|NZD|SGD|HKD|MXN|INR|KRW|VND|JPY|CHF|PHP)\\b';
const NUM = '\\d{1,3}(?:[.,\\s]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?';
const MONEY = new RegExp(`(${SIGN})\\s?(${NUM})|(${NUM})\\s?(${SIGN}|baht\\b|euros?\\b)`, 'gi');
const currencyOf = (sign: string, host: string) => SIGNS.find(([re]) => re.test(sign))?.[1] ?? (/\$/.test(sign) ? DOLLARS[host.split('.').pop() ?? ''] ?? 'USD' : 'EUR');
/** "1.250,50" and "1,250.50" as 1250.50; empty when it isn't a price. */
function amountOf(v: string): string {
  const t = v.replace(/\s/g, '');
  const cut = /[.,](\d{1,2})$/.exec(t);
  const n = Number(`${(cut ? t.slice(0, cut.index) : t).replace(/[.,]/g, '')}.${cut?.[1] ?? '0'}`);
  return Number.isFinite(n) && n > 0 && n < 1e8 ? (Number.isInteger(n) ? String(n) : n.toFixed(2)) : '';
}
const NOT_MINE = /child|kid|infant|baby|senior|over[- ]?\d|under[- ]?\d|student|resident|deposit|voucher|drink|souvenir|locker|parking|shipping|gift|cancel|refund|discount|save|off\b|was\b|less than|more than|under\b|extra|optional|supplement|balance|subtotal|cart/i;
/** The price most people would pay. A hotel's only counts when it's for a night, since it changes with the dates. */
function priceOnPage(lines: string[], host: string, stay: boolean): Price | undefined {
  let best: { how: number; price: Price } | undefined;
  lines.forEach((text, i) => {
    if (text.length > 400) return;
    for (const m of text.matchAll(MONEY)) {
      const amount = amountOf(m[2] ?? m[3]);
      if (!amount) continue;
      const from = Math.max(0, text.slice(0, m.index).search(/[^|;•]*$/));
      const before = text.slice(from, m.index).trim();
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 30);
      // a label can be on the line above its price
      const label = (before || (lines[i - 1]?.length <= 40 ? lines[i - 1] : '')).replace(/[:\-–\s]+$/, '').slice(-60);
      if (NOT_MINE.test(label) || NOT_MINE.test(after.split(/[.;,]/)[0])) continue;
      const night = /night|nuit|noche/i.test(`${label} ${after}`);
      if (stay && !night) continue;
      const adult = /\badults?\b/i.test(`${label} ${after}`);
      const how = (adult ? 6 : 0) + (/per person|\bpp\b|each|ticket|admission|entry/i.test(`${label} ${after}`) ? 4 : 0) + (/\b(price|from|cost|rate)\b/i.test(label) ? 3 : 0) + (night ? 3 : 0) + (text.length < 40 ? 2 : 0);
      if (how && (!best || how > best.how)) best = { how, price: { amount, currency: currencyOf(m[1] ?? m[4], host), label: night ? 'Per night' : adult ? (/\badults?\b.*/i.exec(label)?.[0] ?? 'Adults').slice(0, 40) : /\bfrom\b/i.test(label) ? 'From' : '' } };
    }
  });
  return best?.price;
}
/** The price in the page's own description, before looking through its words. */
function priceSaid(d: Thing | null, m: Record<string, string>): Price | undefined {
  const all = [d?.offers].flat().map(rec).flatMap((o) => (o ? [o, ...[o.offers, o.priceSpecification].flat().map(rec)] : [])).filter((o): o is Thing => !!o);
  const got = all.flatMap((o) => {
    const amount = amountOf(str(o.price ?? o.lowPrice ?? o.minPrice));
    const currency = str(o.priceCurrency).toUpperCase();
    const name = str(o.name).slice(0, 40);
    return amount && /^[A-Z]{3}$/.test(currency) ? [{ amount, currency, label: name || (o.price ? '' : 'From') }] : [];
  });
  const fits = got.filter((x) => !NOT_MINE.test(x.label));
  const one = fits.find((x) => /adult/i.test(x.label)) ?? fits.sort((a, b) => Number(a.amount) - Number(b.amount))[0];
  if (one) return fits.length > 1 && !/adult/i.test(one.label) ? { ...one, label: one.label || 'From' } : one;
  const amount = amountOf(m['product:price:amount'] || m['og:price:amount'] || '');
  const currency = (m['product:price:currency'] || m['og:price:currency'] || '').toUpperCase();
  return amount && /^[A-Z]{3}$/.test(currency) ? { amount, currency, label: '' } : undefined;
}

/** Null when the page says nothing useful, or is only a "are you a robot" page. */
export function readLook(html: string, base: string): Look | null {
  const m = metas(html);
  const d = described(html);
  const title = plain(/<title[^>]*>([^<]{0,300})/i.exec(html)?.[1] ?? '');
  // "Pavilion Hotel, Avalon | Booking.com": the site's own name isn't part of it
  const name = str(d?.name) || (m['og:title'] || title).split(/\s+[|·–—]\s+|\s+-\s+(?=[^-]*$)/)[0].replace(/^★+\s*/, '').trim();
  if (!name || /^(access denied|just a moment|attention required|robot|are you|captcha|pardon|403|404|error|page not found|sign in|log ?in)/i.test(name)) return null;
  const lines = linesOf(html);
  const address = addressIn(d?.address ?? d?.location) || addressOnPage(html, lines);
  const geo = rec(d?.geo) ?? rec(rec([d?.location].flat()[0])?.geo);
  const lat = Number(geo?.latitude ?? m['place:location:latitude'] ?? m['og:latitude'] ?? NaN);
  const lng = Number(geo?.longitude ?? m['place:location:longitude'] ?? m['og:longitude'] ?? NaN);
  const first = [d?.image].flat()[0];
  let image = '';
  try { const src = m['og:image:secure_url'] || m['og:image'] || str(first) || str(rec(first)?.url); const u = new URL(src, base); if (src && u.protocol === 'https:' && !isPrivate(u.hostname) && u.href.length <= 1000) image = u.href; } catch { /* no picture */ }
  const price = priceSaid(d, m) ?? priceOnPage(lines, new URL(base).hostname, !!d && STAYS.test(kind(d)));
  return { name: name.slice(0, 120), address: address.slice(0, 200), image, at: Math.abs(lat) <= 85 && Math.abs(lng) <= 180 && (lat || lng) ? [lat, lng] : null, ...(price ? { price } : null) };
}
