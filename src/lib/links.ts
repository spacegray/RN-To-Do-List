/** Web links inside a task's words. Pure functions, so they run under `node --test`. */

const LINK = /(?<![\p{L}\p{N}@/.])(?:https?:\/\/|www\.)[^\s<>"“”]+/giu;

export type TextPart = { text: string; url?: string };

/** What's left of a match once the sentence around it is taken off: "(see https://a.com/b)." → "https://a.com/b" */
function trimEnd(link: string): string {
  let out = link;
  for (;;) {
    const last = out[out.length - 1];
    if (/[.,;:!?'’*]/.test(last)) out = out.slice(0, -1);
    else if (last === ')' && !out.includes('(')) out = out.slice(0, -1);
    else return out;
  }
}

/** Only real http and https addresses open; "www." gets https in front. */
function address(link: string): string | null {
  try {
    const u = new URL(/^www\./i.test(link) ? `https://${link}` : link);
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
}

/** The text in pieces, plain words and links, in order. */
export function linkParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const m of text.matchAll(LINK)) {
    const link = trimEnd(m[0]);
    const url = address(link);
    if (!url) continue;
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ text: link, url });
    at = m.index + link.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

export const linksIn = (text: string): string[] => [...new Set(linkParts(text).flatMap((p) => (p.url ? [p.url] : [])))];

const TRACKING = /^(utm_\w+|_gl|_ga\w*|_gcl\w*|gclid|gbraid|wbraid|dclid|fbclid|msclkid|ttclid|mc_[ce]id|igshid|srsltid)$/i;
/** The same page without the codes that say which ad it was opened from. */
export function cleanLink(link: string): string {
  const at = link.indexOf('?');
  if (at < 0) return link;
  const [query, ...hash] = link.slice(at + 1).split('#');
  const keep = query.split('&').filter((p) => !TRACKING.test(p.split('=')[0]));
  if (keep.length === query.split('&').length) return link;
  return link.slice(0, at) + (keep.join('&') && `?${keep.join('&')}`) + (hash.length ? `#${hash.join('#')}` : '');
}

/** "example.com", for a button */
export const siteName = (url: string) => new URL(url).hostname.replace(/^www\./, '');

/** Swaps links for single stand-in characters, so reading dates or splitting at commas can't cut one up. */
export function holdLinks(text: string): { text: string; back: (s: string) => string } {
  const held: string[] = [];
  const out = linkParts(text).map((p) => (p.url ? String.fromCharCode(0xe000 + held.push(p.text) - 1) : p.text)).join('');
  return { text: out, back: (s) => s.replace(/[\ue000-\uf8ff]/g, (ch) => held[ch.charCodeAt(0) - 0xe000] ?? ch) };
}
