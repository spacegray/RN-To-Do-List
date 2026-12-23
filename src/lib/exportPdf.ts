/*
 * Lists and notes as a PDF. Every task gets a real checkbox (a form field), so it can be ticked in Preview, Acrobat and
 * browsers, or by hand on paper. Notes keep their bold, colors, highlights, sizes and alignment.
 * Loaded only when someone asks for a PDF. No React Native imports: the fonts come in as bytes, so it runs under `node --test`.
 */
import { PDFDocument, PDFHexString, PDFName, degrees, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib/dist/pdf-lib.esm.min.js'; // self-contained: the default build's tslib import breaks in Metro
import fontkit from '@pdf-lib/fontkit';
import { details, when, type ExportDoc } from './exportDocs.ts';
import { readFormat, type Align } from './noteFormat.ts';

export type PdfFonts = { regular: Uint8Array; bold: Uint8Array; mono: Uint8Array };
export type PdfLook = { swatch: (color: string) => string; tone: Record<string, string>; hilite: Record<string, string>; letter: boolean };

const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const INK = hex('#111111'), SOFT = hex('#55545C'), RULE = hex('#D9D5CB'), WHITE = hex('#FFFFFF');
const MARGIN = 54;

type Run = { text: string; font: PDFFont; size: number; color: RGB; mark?: RGB; strike?: boolean; slant?: boolean };

/** `skipped` is true when some characters (emoji, or a script these fonts don't have) couldn't be drawn. */
export async function toPdf(d: ExportDoc, bytes: PdfFonts, look: PdfLook): Promise<{ data: Uint8Array; skipped: boolean }> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [regular, bold, mono] = await Promise.all([bytes.regular, bytes.bold, bytes.mono].map((b) => pdf.embedFont(b, { subset: true })));
  const known = new Map([regular, bold, mono].map((f) => [f, new Set(f.getCharacterSet())]));
  const names = [...d.lists.map((l) => l.name), ...d.notes.map((n) => n.title || 'Untitled')];
  pdf.setTitle(names.length === 1 ? names[0] : d.lists.length ? 'My lists' : 'My notes', { showInWindowTitleBar: true });
  pdf.setCreator('Plan & Figure');
  pdf.setProducer('Plan & Figure');
  pdf.setLanguage('en');
  const form = pdf.getForm();

  let skipped = false;
  const clean = (text: string, font: PDFFont) => {
    const has = known.get(font)!;
    let out = '';
    for (const ch of text.normalize('NFC').replace(/\t/g, '    ')) {
      if (has.has(ch.codePointAt(0)!)) out += ch;
      else if (/\s/.test(ch)) out += ' ';
      else if (/[\u200B-\u200F\uFE0E\uFE0F\u2060]/.test(ch)) continue; // invisible anyway
      else { skipped = true; if (/[\p{L}\p{N}]/u.test(ch)) out += '?'; }
    }
    return out;
  };

  const [W, H] = look.letter ? [612, 792] : [595, 842];
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - MARGIN;
  const fresh = () => { page = pdf.addPage([W, H]); y = H - MARGIN; };
  const room = (need: number) => { if (y - need < MARGIN) fresh(); };

  /** Breaks runs into lines no wider than `width`, at spaces, or inside a word that's longer than a whole line. */
  const wrap = (runs: Run[], width: number): Run[][] => {
    const lines: Run[][] = [[]];
    let used = 0;
    const put = (r: Run, text: string, w: number) => {
      const line = lines[lines.length - 1];
      const last = line[line.length - 1] as (Run & { of?: Run }) | undefined;
      if (last && last.of === r) last.text += text; else line.push({ ...r, text, of: r } as Run);
      used += w;
    };
    // a word can cross runs ("half**bold**"), so gather its pieces before deciding where it goes
    let word: { r: Run; text: string; w: number }[] = [];
    const flush = () => {
      const w = word.reduce((n, p) => n + p.w, 0);
      if (used > 0 && used + w > width) { lines.push([]); used = 0; }
      for (const p of word) {
        if (w <= width) { put(p.r, p.text, p.w); continue; }
        for (const ch of p.text) {
          const cw = p.r.font.widthOfTextAtSize(ch, p.r.size);
          if (used > 0 && used + cw > width) { lines.push([]); used = 0; }
          put(p.r, ch, cw);
        }
      }
      word = [];
    };
    for (const r of runs) {
      for (const part of clean(r.text, r.font).split(/( +)/)) {
        if (!part) continue;
        const w = r.font.widthOfTextAtSize(part, r.size);
        if (part[0] === ' ') { flush(); if (used + w <= width) put(r, part, w); } else word.push({ r, text: part, w });
      }
    }
    flush();
    return lines;
  };
  const widthOf = (line: Run[]) => line.reduce((n, r) => n + r.font.widthOfTextAtSize(r.text, r.size), 0);

  /** Writes runs from `x`, moving down and onto new pages as needed. `first` runs once the first line has its place. */
  const write = (runs: Run[], o: { x?: number; lead: number; align?: Align; first?: (baseline: number) => void }) => {
    const x0 = o.x ?? MARGIN;
    const width = W - MARGIN - x0;
    wrap(runs, width).forEach((line, i) => {
      const lead = Math.max(o.lead, ...line.map((r) => r.size * 1.35));
      room(lead);
      y -= lead;
      const base = y + lead * 0.28;
      if (i === 0) o.first?.(base);
      let x = x0 + (o.align === 'center' ? (width - widthOf(line)) / 2 : o.align === 'right' ? width - widthOf(line) : 0);
      for (const r of line) {
        const w = r.font.widthOfTextAtSize(r.text, r.size);
        if (r.mark) page.drawRectangle({ x, y: base - r.size * 0.24, width: w, height: r.size * 1.16, color: r.mark });
        page.drawText(r.text, { x, y: base, size: r.size, font: r.font, color: r.color, ...(r.slant ? { ySkew: degrees(12) } : {}) });
        if (r.strike) page.drawLine({ start: { x, y: base + r.size * 0.28 }, end: { x: x + w, y: base + r.size * 0.28 }, thickness: Math.max(0.8, r.size / 16), color: r.color });
        x += w;
      }
    });
  };

  const heading = (text: string, dot?: RGB) => {
    room(90); // never a heading alone at the bottom
    write([{ text, font: bold, size: 24, color: INK }], {
      x: dot ? MARGIN + 24 : MARGIN, lead: 32,
      first: dot ? (b) => page.drawCircle({ x: MARGIN + 7, y: b + 8, size: 7, color: dot, borderColor: INK, borderWidth: 1.4 }) : undefined,
    });
  };

  let box = 0;
  d.lists.forEach((l, n) => {
    if (n) y -= 26;
    heading(l.name, hex(look.swatch(l.color)));
    const done = l.tasks.filter((t) => t.done).length;
    write([{ text: l.tasks.length ? `${done} of ${l.tasks.length} done` : 'No tasks', font: regular, size: 10.5, color: SOFT }], { x: MARGIN + 24, lead: 16 });
    y -= 8;
    for (const t of l.tasks) {
      const more = details(t, d.made);
      room(more ? 40 : 26);
      y -= 4;
      write([{ text: t.title, font: regular, size: 13, color: INK }], {
        x: MARGIN + 24, lead: 19,
        first: (b) => {
          const c = form.createCheckBox(`task.${++box}`);
          c.acroField.dict.set(PDFName.of('TU'), PDFHexString.fromText(t.title)); // what a screen reader says
          c.addToPage(page, { x: MARGIN, y: b - 2.6, width: 14, height: 14, borderWidth: 1.4, borderColor: INK, backgroundColor: WHITE, textColor: INK });
          if (t.done) c.check();
        },
      });
      if (more) write([{ text: more, font: regular, size: 10, color: SOFT }], { x: MARGIN + 24, lead: 14 });
      y -= 4;
      page.drawLine({ start: { x: MARGIN + 24, y }, end: { x: W - MARGIN, y }, thickness: 0.6, color: RULE });
    }
  });

  d.notes.forEach((note, n) => {
    if (n || d.lists.length) { y -= 22; room(110); if (y < H - MARGIN) page.drawLine({ start: { x: MARGIN, y }, end: { x: W - MARGIN, y }, thickness: 1.4, color: INK }); y -= 12; }
    heading(note.title || 'Untitled');
    if (note.reminder) write([{ text: `Reminder: ${when(note.reminder, d.made)}`, font: regular, size: 10.5, color: SOFT }], { lead: 16 });
    y -= 8;
    if (note.calc?.length) {
      for (const c of note.calc) write([{ text: `${c.expr} = `, font: mono, size: 11, color: SOFT }, { text: c.result, font: mono, size: 11, color: INK }], { lead: 17 });
      y -= 8;
    }
    if (!note.body) return;
    const byLine = new Map(readFormat(note.format, note.body)?.lines.map((l) => [l.n, l]));
    note.body.split('\n').forEach((text, i) => {
      const line = byLine.get(i);
      const base: Run = { text: '', font: regular, size: 12.5, color: INK };
      const runs: Run[] = [];
      let at = 0;
      for (const s of line?.s ?? []) {
        if (s.f > at) runs.push({ ...base, text: text.slice(at, s.f) });
        runs.push({
          text: text.slice(s.f, s.t), font: s.b ? bold : regular, size: s.z === 'small' ? 10.5 : s.z === 'large' ? 17 : 12.5,
          color: s.c ? hex(look.tone[s.c]) : INK, mark: s.m ? hex(look.hilite[s.m]) : undefined, strike: !!s.x, slant: !!s.i,
        });
        at = s.t;
      }
      if (at < text.length) runs.push({ ...base, text: text.slice(at) });
      if (runs.length) write(runs, { lead: 19, align: line?.a }); else y -= 12;
    });
  });

  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const foot = `Plan & Figure  ·  planandfigure.com${pages.length > 1 ? `  ·  ${i + 1} of ${pages.length}` : ''}`;
    p.drawText(foot, { x: (W - regular.widthOfTextAtSize(foot, 9)) / 2, y: 28, size: 9, font: regular, color: SOFT });
  });
  return { data: await pdf.save(), skipped };
}
