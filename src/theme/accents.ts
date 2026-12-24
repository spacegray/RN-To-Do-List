/*
 * The app's accent colors, worked out from the gradient picked in the color panel. Pure functions (tested with
 * `node --test`). Whatever is picked, text stays readable: fills carry black or white text, whichever is clearer, and
 * the accent used for words is deepened or lightened until it reads on the page.
 */

type RGB = [number, number, number];
const rgb = (hex: string): RGB => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB); };

/** Relative luminance (WCAG) of a #rrggbb color. */
export function lum(color: string): number {
  const ch = rgb(color).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const chroma = (color: string) => { const c = rgb(color); return Math.max(...c) - Math.min(...c); };

const INK = '#111111';
const WHITE = '#FFFFFF';
/** Dark or white text for `fill`, whichever is clearer; mid grays need full black to be clear enough. */
export function textOn(fill: string): string {
  const best = contrast(fill, INK) >= contrast(fill, WHITE) ? INK : WHITE;
  return contrast(fill, best) >= 4.5 ? best : '#000000';
}

/** `color`, moved toward black or white only as far as it takes to read as text on every one of `pages`. */
export function readable(color: string, pages: string[], min = 4.5): string {
  const toward = lum(pages[0]) > 0.4 ? INK : WHITE;
  for (let t = 0; t < 1; t += 0.05) {
    const c = mix(color, toward, t);
    if (pages.every((p) => contrast(c, p) >= min)) return c;
  }
  return toward;
}

export type Accents = {
  /** words, borders of what's chosen */ violet: string;
  /** strong buttons: add, new, equals */ coral: string;
  /** calculator operators, the notepad's margin */ pink: string;
  /** main buttons and highlights */ lime: string;
  /** the chosen tab or chip */ tab: string; onTab: string;
  onViolet: string; onCoral: string; onPink: string; onLime: string;
  /** the equals key and finished checkboxes */ eq: [string, string]; onEq: string;
  gradient: [string, string, ...string[]];
};

export function accentsFrom(fill: string[], pages: string[]): Accents {
  const byLight = [...fill].sort((a, b) => lum(b) - lum(a));
  const pink = byLight[0];
  const coral = byLight[byLight.length - 1];
  const between = byLight.slice(1, -1).sort((a, b) => chroma(b) - chroma(a));
  const lime = between[0] ?? mix(pink, coral, 0.5);
  const onCoral = textOn(coral);
  const violet = readable(coral, pages);
  return {
    violet, coral, pink, lime, tab: violet, onTab: textOn(violet),
    onViolet: textOn(violet), onCoral, onPink: textOn(pink), onLime: textOn(lime),
    // shaded away from its text color, so the text only gets clearer across the key
    eq: [mix(coral, onCoral === WHITE ? INK : WHITE, 0.22), coral], onEq: onCoral,
    gradient: fill as [string, string, ...string[]],
  };
}

const HEX = /^#[0-9a-f]{6}$/i;

/** The color across the wheel from `color`, at a clear, bright strength. Null for grays, which have no opposite. */
export function complement(color: string): string | null {
  const [r, g, b] = rgb(color);
  if (chroma(color) < 24) return null;
  const top = Math.max(r, g, b), low = Math.min(r, g, b), d = top - low;
  const hue = top === r ? ((g - b) / d + 6) % 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const h = (hue + 3) % 6;
  const [s, l] = [0.9, 0.6];
  const a = s * Math.min(l, 1 - l);
  const ch = (n: number) => { const k = (n + h * 2) % 12; return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; };
  return hex([ch(0), ch(8), ch(4)]);
}

/** What a plain button or row fills with under the mouse: the accent's opposite, as strong as `words` on it allow. */
export function hoverFill(accent: string, card: string, words: string[]): string {
  const to = complement(accent);
  if (!to) return mix(card, words[0], 0.09);
  for (let t = 0.5; t > 0.08; t -= 0.03) {
    const c = mix(card, to, t);
    if (words.every((w) => contrast(c, w) >= 4.5) && contrast(c, accent) >= 3) return c;
  }
  return mix(card, words[0], 0.09);
}

/** A filled button under the mouse: moved away from its text color, so the words only get clearer. */
export const hoverSolid = (fill: string) => (HEX.test(fill) ? mix(fill, textOn(fill) === WHITE ? INK : WHITE, 0.24) : fill);
