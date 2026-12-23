/*
 * Lists and notes as a PDF that looks like the app's notepad. The sheet (paper, lines, margin, holes, logo) is drawn once,
 * kept, and stamped under every page; only words, checkboxes and links are added per page. Tasks get real checkboxes (form
 * fields), so they can be ticked in Preview, Acrobat and browsers, or by hand on paper, and lines left over can be typed on.
 * Loaded only when someone asks for a PDF. No React Native imports: the fonts come in as bytes, so it runs under `node --test`.
 */
import { PDFDocument, PDFHexString, PDFName, PDFString, degrees, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib/dist/pdf-lib.esm.min.js'; // self-contained: the default build's tslib import breaks in Metro
import fontkit from '@pdf-lib/fontkit';
import { AMP, BOX } from './ampPath.ts';
import { details, when, type ExportDoc } from './exportDocs.ts';
import { readFormat, type Align } from './noteFormat.ts';

export type PdfFonts = { regular: Uint8Array; bold: Uint8Array; mono: Uint8Array };
export type PdfLook = { swatch: (color: string) => string; tone: Record<string, string>; hilite: Record<string, string>; letter: boolean };

const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const INK = hex('#111111'), SOFT = hex('#55545C'), WHITE = hex('#FFFFFF');
const PAPER = hex('#FFFDF6'), RULE = hex('#CFDCEC'), PINK = hex('#FFB3D1'), LIME = hex('#D8F55B');
const SITE = 'https://planandfigure.com';

/** Where things sit on the sheet, in points from the page's bottom left. */
const ROW = 24;
const frame = (letter: boolean) => {
  const [W, H] = letter ? [612, 792] : [595, 842];
  const left = 36, right = W - 40, top = H - 34, headY = top - 54;
  const rows = Math.floor((headY - 66) / ROW);
  return { W, H, left, right, top, headY, rows, bottom: headY - rows * ROW, margin: left + 20, text: left + 60, end: right - 18 };
};
type Frame = ReturnType<typeof frame>;
const KEY = 30; // the logo's size
const link = (f: Frame) => ({ x: f.W / 2 - 68, y: 21, w: 136, h: 24 });

const rounded = (w: number, h: number, r: number) =>
  `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`;

/** The empty sheet, made once per paper size and kept for the next export. */
const sheets = new Map<boolean, Promise<Uint8Array>>();
function sheet(letter: boolean, boldBytes: Uint8Array): Promise<Uint8Array> {
  const kept = sheets.get(letter);
  if (kept) return kept;
  const made = (async () => {
    const f = frame(letter);
    const pdf = await PDFDocument.create();
    pdf.registerFontkit(fontkit);
    const bold = await pdf.embedFont(boldBytes, { subset: true });
    const p = pdf.addPage([f.W, f.H]);
    const w = f.right - f.left, h = f.top - f.bottom;
    const page = rounded(w, h, 16);
    p.drawSvgPath(page, { x: f.left + 5, y: f.top - 5, color: INK });
    p.drawSvgPath(page, { x: f.left, y: f.top, color: PAPER });
    for (let i = 1; i < f.rows; i++) p.drawLine({ start: { x: f.left, y: f.headY - i * ROW }, end: { x: f.right, y: f.headY - i * ROW }, thickness: 0.8, color: RULE });
    p.drawLine({ start: { x: f.margin, y: f.bottom }, end: { x: f.margin, y: f.headY }, thickness: 1.4, color: PINK });
    p.drawLine({ start: { x: f.left, y: f.headY }, end: { x: f.right, y: f.headY }, thickness: 1.6, color: INK });
    p.drawSvgPath(page, { x: f.left, y: f.top, borderColor: INK, borderWidth: 1.6 });
    for (let i = 0; i < 4; i++) p.drawCircle({ x: (f.left + f.right) / 2 + (i - 1.5) * 34, y: f.top - 14, size: 4.6, color: WHITE, borderColor: INK, borderWidth: 1.3 });
    // the logo: the lime "&" key with its hard shadow, then the name
    const kx = f.left + 14, ky = f.top - 12;
    const key = rounded(KEY, KEY, KEY * 0.24);
    p.drawSvgPath(key, { x: kx + 2, y: ky - 2, color: INK });
    p.drawSvgPath(key, { x: kx, y: ky, color: LIME, borderColor: INK, borderWidth: 1.4 });
    const s = (KEY * 0.62) / BOX.h;
    p.drawSvgPath(AMP, { x: kx + KEY / 2 - (BOX.x + BOX.w / 2) * s, y: ky - KEY / 2 + (BOX.y + BOX.h / 2) * s, scale: s, color: INK });
    p.drawText('Plan & Figure', { x: kx + KEY + 11, y: ky - KEY / 2 - 5, size: 15, font: bold, color: INK });
    // the button under the sheet
    const b = link(f);
    const pill = rounded(b.w, b.h, b.h / 2);
    p.drawSvgPath(pill, { x: b.x + 2, y: b.y + b.h - 2, color: INK });
    p.drawSvgPath(pill, { x: b.x, y: b.y + b.h, color: LIME, borderColor: INK, borderWidth: 1.4 });
    const label = 'Open Plan & Figure';
    p.drawText(label, { x: b.x + (b.w - bold.widthOfTextAtSize(label, 11)) / 2, y: b.y + 8.4, size: 11, font: bold, color: INK });
    return pdf.save();
  })();
  sheets.set(letter, made);
  made.catch(() => sheets.delete(letter));
  return made;
}

/** Lines left to type on under a list or a note, when its last sheet has room. */
const SPARE = 10;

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

  const f = frame(look.letter);
  const [stamp] = await pdf.embedPdf(await sheet(look.letter, bytes.bold));
  const date = new Date(d.made).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const linkTo = (p: PDFPage, x: number, y: number, w: number, h: number) => p.node.addAnnot(pdf.context.register(pdf.context.obj({
    Type: 'Annot', Subtype: 'Link', Rect: [x, y, x + w, y + h], Border: [0, 0, 0], Contents: PDFHexString.fromText('Open Plan & Figure'),
    A: { Type: 'Action', S: 'URI', URI: PDFString.of(SITE) },
  })));

  let page!: PDFPage;
  let row = 0; // the next free line on this sheet
  let name = '';
  const newSheet = () => {
    page = pdf.addPage([f.W, f.H]);
    page.drawPage(stamp);
    page.drawText(date, { x: f.end - regular.widthOfTextAtSize(date, 11), y: f.top - 31, size: 11, font: regular, color: SOFT });
    linkTo(page, f.left + 12, f.top - 46, 150, 38);
    const b = link(f);
    linkTo(page, b.x, b.y, b.w, b.h);
    row = 0;
  };
  /** Takes the next line and gives back where its words sit. A full sheet carries on to another. */
  const nextRow = () => {
    if (row >= f.rows) { newSheet(); onRow([{ text: `${name}, continued`, font: bold, size: 12, color: SOFT }]); }
    row++;
    return f.headY - row * ROW + 7;
  };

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
    for (const line of lines) { const last = line[line.length - 1]; if (last) last.text = last.text.trimEnd(); }
    return lines;
  };
  const widthOf = (line: Run[]) => line.reduce((n, r) => n + r.font.widthOfTextAtSize(r.text, r.size), 0);

  const draw = (line: Run[], x: number, base: number) => {
    for (const r of line) {
      const w = r.font.widthOfTextAtSize(r.text, r.size);
      if (r.mark) page.drawRectangle({ x, y: base - r.size * 0.24, width: w, height: r.size * 1.16, color: r.mark });
      page.drawText(r.text, { x, y: base, size: r.size, font: r.font, color: r.color, ...(r.slant ? { ySkew: degrees(12) } : {}) });
      if (r.strike) page.drawLine({ start: { x, y: base + r.size * 0.28 }, end: { x: x + w, y: base + r.size * 0.28 }, thickness: Math.max(0.8, r.size / 16), color: r.color });
      x += w;
    }
  };
  /** Writes runs on the ruled lines, one line of words per rule. `first` runs once the first one has its place. */
  function onRow(runs: Run[], o: { x?: number; align?: Align; first?: (base: number) => void } = {}): { end: number; base: number; lines: number } {
    const x0 = o.x ?? f.text;
    const width = f.end - x0;
    const lines = wrap(runs, width);
    let end = x0, base = 0;
    lines.forEach((line, i) => {
      base = nextRow();
      if (i === 0) o.first?.(base);
      const w = widthOf(line);
      const x = x0 + (o.align === 'center' ? (width - w) / 2 : o.align === 'right' ? width - w : 0);
      draw(line, x, base);
      end = x + w;
    });
    return { end, base, lines: lines.length };
  }

  /** A new sheet with its name in large letters over two lines, and a few words at the right. */
  const start = (title: string, side: string, dot?: RGB) => {
    name = title;
    newSheet();
    const beside = side ? regular.widthOfTextAtSize(side, 10.5) + 16 : 0;
    const x = dot ? f.text : f.margin + 14;
    const lines = wrap([{ text: title, font: bold, size: 21, color: INK }], f.end - x - beside);
    lines.forEach((line, i) => {
      row += i ? 1 : 2;
      const base = f.headY - row * ROW + 8;
      if (!i && dot) page.drawCircle({ x: f.margin + 21, y: base + 7, size: 7, color: dot, borderColor: INK, borderWidth: 1.4 });
      if (!i && side) draw([{ text: side, font: regular, size: 10.5, color: SOFT }], f.end - beside + 16, base);
      draw(line, x, base);
    });
  };

  let box = 0;
  const checkbox = (base: number, label: string, on: boolean) => {
    const c = form.createCheckBox(`task.${++box}`);
    c.acroField.dict.set(PDFName.of('TU'), PDFHexString.fromText(label)); // what a screen reader says
    c.addToPage(page, { x: f.margin + 14, y: base - 2.6, width: 14, height: 14, borderWidth: 1.4, borderColor: INK, backgroundColor: WHITE, textColor: INK });
    if (on) c.check();
  };
  /** Empty lines to type on. They use the PDF viewer's own Helvetica, which has every letter and adds no size. */
  const spareLines = (x: number, tick: boolean) => {
    for (let i = 0; i < SPARE && row < f.rows - 1; i++) {
      const base = nextRow();
      if (tick) checkbox(base, 'New task done', false);
      const t = form.createTextField(`line.${++box}`);
      t.acroField.dict.set(PDFName.of('TU'), PDFHexString.fromText(tick ? 'Type a new task' : 'Type a line'));
      t.addToPage(page, { x, y: base - 5, width: f.end - x, height: ROW - 4, borderWidth: 0, backgroundColor: undefined, borderColor: undefined, textColor: INK });
      t.setFontSize(12);
    }
  };

  for (const l of d.lists) {
    const done = l.tasks.filter((t) => t.done).length;
    start(l.name, l.tasks.length ? `${done} of ${l.tasks.length} done` : 'No tasks yet', hex(look.swatch(l.color)));
    for (const t of l.tasks) {
      const more = details(t, d.made);
      const title: Run = { text: t.title, font: regular, size: 13, color: INK };
      // a task that doesn't fit on this sheet starts the next one, instead of splitting over two
      const need = wrap([title], f.end - f.text).length;
      if (row + need > f.rows && need < f.rows) row = f.rows;
      const at = onRow([title], { first: (b) => checkbox(b, t.title, t.done) });
      if (!more) continue;
      // the small print goes at the right of the same line when it fits, otherwise on the next
      const small: Run = { text: clean(more, regular), font: regular, size: 9.5, color: SOFT };
      const w = widthOf([small]);
      if (at.end + 14 + w <= f.end) draw([small], f.end - w, at.base); else onRow([small]);
    }
    spareLines(f.text - 2, true);
  }

  for (const note of d.notes) {
    const x = f.margin + 14;
    start(note.title || 'Untitled', note.reminder ? `Reminder: ${when(note.reminder, d.made)}` : '');
    for (const c of note.calc ?? []) onRow([{ text: `${c.expr} = `, font: mono, size: 11, color: SOFT }, { text: c.result, font: mono, size: 11, color: INK }], { x });
    if (note.calc?.length && note.body) nextRow();
    const byLine = new Map(readFormat(note.format, note.body)?.lines.map((l) => [l.n, l]));
    (note.body ? note.body.split('\n') : []).forEach((text, i) => {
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
      if (runs.length) onRow(runs, { x, align: line?.a }); else nextRow();
    });
    spareLines(x - 2, false);
  }

  const pages = pdf.getPages();
  if (pages.length > 1) pages.forEach((p, i) => {
    const foot = `${i + 1} of ${pages.length}`;
    p.drawText(foot, { x: f.right - regular.widthOfTextAtSize(foot, 9.5), y: 29, size: 9.5, font: regular, color: SOFT });
  });
  return { data: await pdf.save(), skipped };
}
