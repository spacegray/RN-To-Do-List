/*
 * Formatting for notes, kept apart from the text. `body` stays plain (search, previews, reminders and older versions of
 * the app read it as it is) and `format` says which characters are bold, colored and so on, line by line.
 *
 * `h` is a fingerprint of the text the formatting was made for. If the text was changed by something that doesn't know
 * about formatting, the two no longer match and the note is shown plain, never with the wrong words marked.
 *
 * Colors, sizes and highlights are saved by name, so each theme can use a readable shade. Pure functions, no React Native
 * imports: they run under `node --test`.
 */

export const ALIGNS = ['left', 'center', 'right'] as const;
export const SIZES = ['small', 'large'] as const;
export const TONES = ['violet', 'red', 'green', 'blue', 'gray'] as const;
export const HILITES = ['lime', 'pink', 'sun', 'sky'] as const;
export type Align = (typeof ALIGNS)[number];
export type Size = (typeof SIZES)[number];
export type Tone = (typeof TONES)[number];
export type Hilite = (typeof HILITES)[number];

/** Characters `f` up to `t` of a line: b bold, i italic, x crossed out, z size, c text color, m highlight. */
export type Span = { f: number; t: number; b?: 1; i?: 1; x?: 1; z?: Size; c?: Tone; m?: Hilite };
/** `n` is the line number in the text; only lines with formatting are listed. */
export type FormatLine = { n: number; a?: Align; s?: Span[] };
export type NoteFormat = { v: 1; h: string; lines: FormatLine[] };

export type DocMark = { type: string; attrs?: Record<string, unknown> };
export type DocNode = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: DocMark[]; content?: DocNode[] };

/** A short fingerprint of the text (FNV-1a), with its length. */
export function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${text.length}.${h.toString(36)}`;
}

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined => (list.includes(v as T) ? (v as T) : undefined);
const rec = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : null);

/** Saved formatting, checked: only known values, in range and in order. Null when there's none or it isn't for this text. */
export function readFormat(raw: unknown, body: string): NoteFormat | null {
  const r = rec(raw);
  if (!r || r.v !== 1 || !Array.isArray(r.lines) || r.h !== fingerprint(body)) return null;
  const text = body.split('\n');
  const lines: FormatLine[] = [];
  for (const item of r.lines) {
    const l = rec(item);
    const n = l?.n;
    if (!l || typeof n !== 'number' || !(n in text) || n <= (lines.at(-1)?.n ?? -1)) continue;
    const line: FormatLine = { n };
    const a = oneOf(ALIGNS, l.a);
    if (a && a !== 'left') line.a = a;
    const spans: Span[] = [];
    for (const it of Array.isArray(l.s) ? l.s : []) {
      const s = rec(it);
      if (!s || !Number.isInteger(s.f) || !Number.isInteger(s.t)) continue;
      const f = s.f as number;
      const t = s.t as number;
      if (f < (spans.at(-1)?.t ?? 0) || t <= f || t > text[n].length) continue;
      const span: Span = { f, t };
      if (s.b) span.b = 1;
      if (s.i) span.i = 1;
      if (s.x) span.x = 1;
      const z = oneOf(SIZES, s.z), c = oneOf(TONES, s.c), m = oneOf(HILITES, s.m);
      if (z) span.z = z;
      if (c) span.c = c;
      if (m) span.m = m;
      if (Object.keys(span).length > 2) spans.push(span);
    }
    if (spans.length) line.s = spans;
    if (line.a || line.s) lines.push(line);
  }
  return lines.length ? { v: 1, h: r.h as string, lines } : null;
}

const marksOf = (s: Span): DocMark[] => [
  ...(s.b ? [{ type: 'bold' }] : []), ...(s.i ? [{ type: 'italic' }] : []), ...(s.x ? [{ type: 'strike' }] : []),
  ...(s.z ? [{ type: 'size', attrs: { name: s.z } }] : []), ...(s.c ? [{ type: 'tone', attrs: { name: s.c } }] : []),
  ...(s.m ? [{ type: 'hilite', attrs: { name: s.m } }] : []),
];

/** The note as an editor document: one paragraph per line. */
export function toDoc(body: string, raw: unknown): DocNode {
  const format = readFormat(raw, body);
  const byLine = new Map(format?.lines.map((l) => [l.n, l]));
  return {
    type: 'doc',
    content: body.split('\n').map((text, n) => {
      const line = byLine.get(n);
      const content: DocNode[] = [];
      const add = (from: number, to: number, marks: DocMark[] = []) => {
        if (to > from) content.push({ type: 'text', text: text.slice(from, to), ...(marks.length ? { marks } : {}) });
      };
      let at = 0;
      for (const s of line?.s ?? []) { add(at, s.f); add(s.f, s.t, marksOf(s)); at = s.t; }
      add(at, text.length);
      return { type: 'paragraph', attrs: { align: line?.a ?? 'left' }, ...(content.length ? { content } : {}) };
    }),
  };
}

/** The editor document back as plain text and its formatting (null when nothing is formatted). */
export function fromDoc(doc: DocNode): { body: string; format: NoteFormat | null } {
  const text: string[] = [];
  const lines: FormatLine[] = [];
  for (const p of doc.content ?? []) {
    const a = oneOf(ALIGNS, p.attrs?.align);
    let line = '';
    let spans: Span[] = [];
    const end = () => {
      if (spans.length || (a && a !== 'left')) lines.push({ n: text.length, ...(a && a !== 'left' ? { a } : {}), ...(spans.length ? { s: spans } : {}) });
      text.push(line);
      line = '';
      spans = [];
    };
    for (const node of p.content ?? []) {
      if (node.type === 'hardBreak') { end(); continue; }
      const chunk = (node.text ?? '').replace(/\r?\n/g, ' ');
      const span: Span = { f: line.length, t: line.length + chunk.length };
      line += chunk;
      for (const m of node.marks ?? []) {
        if (m.type === 'bold') span.b = 1;
        if (m.type === 'italic') span.i = 1;
        if (m.type === 'strike') span.x = 1;
        if (m.type === 'size') span.z = oneOf(SIZES, m.attrs?.name);
        if (m.type === 'tone') span.c = oneOf(TONES, m.attrs?.name);
        if (m.type === 'hilite') span.m = oneOf(HILITES, m.attrs?.name);
      }
      if (chunk && Object.keys(span).length > 2) spans.push(span);
    }
    end();
  }
  const body = text.join('\n');
  return { body, format: lines.length ? { v: 1, h: fingerprint(body), lines } : null };
}

/** The note as Markdown: bold, italic and crossed out. Markdown has no color, size, highlight or alignment. */
export function noteMarkdown(body: string, raw: unknown): string {
  const format = readFormat(raw, body);
  if (!format) return body;
  const out = body.split('\n');
  for (const l of format.lines) {
    const line = out[l.n];
    let md = '';
    let at = 0;
    // neighbours that look the same in Markdown join up, so a color change inside bold text isn't "**a****b**"
    const runs: Span[] = [];
    for (const s of l.s ?? []) {
      const last = runs.at(-1);
      if (last && last.t === s.f && last.b === s.b && last.i === s.i && last.x === s.x) last.t = s.t;
      else runs.push({ ...s });
    }
    for (const s of runs) {
      const [, before, word, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(line.slice(s.f, s.t))!;
      const open = `${s.x ? '~~' : ''}${s.b ? '**' : ''}${s.i ? '*' : ''}`;
      const close = [...open].reverse().join('');
      md += line.slice(at, s.f) + (word ? before + open + word + close + after : before + after);
      at = s.t;
    }
    out[l.n] = md + line.slice(at);
  }
  return out.join('\n');
}

export const MAX_FORMAT = 64_000;
/** What to send to the account: nothing if it's not for this text, or far larger than any real note needs. */
export function formatToSend(raw: unknown, body: string): NoteFormat | null {
  const f = readFormat(raw, body);
  return f && JSON.stringify(f).length <= MAX_FORMAT ? f : null;
}
