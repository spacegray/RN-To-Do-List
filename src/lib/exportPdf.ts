/*
 * Lists and notes as a PDF that looks like the app's notepad. The sheet (paper, lines, margin, holes, logo) is drawn once,
 * kept, and stamped under every page; only words, checkboxes and links are added per page. Tasks get real checkboxes (form
 * fields), so they can be ticked in Preview, Acrobat and browsers, or by hand on paper, and lines left over can be typed on.
 * Loaded only when someone asks for a PDF. No React Native imports: the fonts come in as bytes, so it runs under `node --test`.
 */
import { PDFDocument, PDFHexString, PDFName, PDFString, degrees, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib/dist/pdf-lib.esm.min.js'; // self-contained: the default build's tslib import breaks in Metro
import fontkit from '@pdf-lib/fontkit';
import { AMP, BOX } from './ampPath.ts';
import { detailParts, details, when, type ExportDoc } from './exportDocs.ts';
import { readFormat, type Align } from './noteFormat.ts';

export type PdfFonts = { regular: Uint8Array; bold: Uint8Array; mono: Uint8Array };
export type PdfLook = { swatch: (color: string) => string; tone: Record<string, string>; hilite: Record<string, string>; paper: Paper };

const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const INK = hex('#111111'), SOFT = hex('#55545C'), WHITE = hex('#FFFFFF');
const PAPER = hex('#FFFDF6'), RULE = hex('#CFDCEC'), PINK = hex('#FFB3D1'), LIME = hex('#D8F55B');
const SITE = 'https://planandfigure.com';

/** Full pages for paper and computers; a phone's width with large text, so nothing is shrunk to fit its screen. */
export type Paper = 'letter' | 'a4' | 'phone';

/** Letter sizes and spacing, in points. */
const PRINT = {
  row: 24, lift: 7, key: 30, brand: 15, date: 11, title: 21, side: 10.5, task: 13, small: 9.5, body: 12.5, bodySmall: 10.5, bodyLarge: 17, mono: 11, more: 12,
  box: 14, drop: 2.6, dot: 7, stroke: 1.4, field: 12, page: 9.5, button: 11, spare: 10,
};
/** `body` is the size for words the writer left alone; Small and Large, picked in the note, step down and up from it. */
const PHONE: typeof PRINT = {
  row: 30, lift: 9, key: 38, brand: 19, date: 15, title: 28, side: 15, task: 17, small: 14, body: 17, bodySmall: 14, bodyLarge: 21, mono: 15, more: 15,
  box: 22, drop: 5, dot: 9, stroke: 2, field: 16, page: 14, button: 17, spare: 5,
};

/** Where things sit on the sheet, from the page's bottom left. */
function frame(paper: Paper) {
  if (paper === 'phone') {
    const W = 390, rows = 22, bottom = 68, headY = bottom + rows * PHONE.row, H = headY + 78;
    return { ...PHONE, phone: true, W, H, left: 0, right: W, top: H, headY, rows, bottom, margin: 14, text: 65, end: W - 16, link: { x: W / 2 - 100, y: 15, w: 200, h: 40 } };
  }
  const [W, H] = paper === 'letter' ? [612, 792] : [595, 842];
  const left = 36, right = W - 40, top = H - 34, headY = top - 54;
  const rows = Math.floor((headY - 66) / PRINT.row);
  return {
    ...PRINT, phone: false, W, H, left, right, top, headY, rows, bottom: headY - rows * PRINT.row, margin: left + 20, text: left + 60, end: right - 18,
    link: { x: W / 2 - 68, y: 21, w: 136, h: 24 },
  };
}

const rounded = (w: number, h: number, r: number) =>
  `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`;

/** The empty sheet, made once per size and kept for the next export. */
const sheets = new Map<Paper, Promise<Uint8Array>>();
function sheet(paper: Paper, boldBytes: Uint8Array): Promise<Uint8Array> {
  const kept = sheets.get(paper);
  if (kept) return kept;
  const made = (async () => {
    const f = frame(paper);
    const pdf = await PDFDocument.create();
    pdf.registerFontkit(fontkit);
    const bold = await pdf.embedFont(boldBytes, { subset: true });
    const p = pdf.addPage([f.W, f.H]);
    const across = (y: number, thickness: number, color: RGB) => p.drawLine({ start: { x: f.left, y }, end: { x: f.right, y }, thickness, color });
    const page = rounded(f.right - f.left, f.top - f.bottom, 16);
    if (f.phone) {
      // edge to edge: the phone is the frame
      p.drawRectangle({ x: 0, y: 0, width: f.W, height: f.H, color: WHITE });
      p.drawRectangle({ x: 0, y: f.bottom, width: f.W, height: f.H - f.bottom, color: PAPER });
    } else {
      p.drawSvgPath(page, { x: f.left + 5, y: f.top - 5, color: INK });
      p.drawSvgPath(page, { x: f.left, y: f.top, color: PAPER });
    }
    for (let i = 1; i < f.rows; i++) across(f.headY - i * f.row, 0.8, RULE);
    p.drawLine({ start: { x: f.margin, y: f.bottom }, end: { x: f.margin, y: f.headY }, thickness: f.stroke, color: PINK });
    across(f.headY, f.stroke, INK);
    if (f.phone) across(f.bottom, f.stroke, INK);
    else {
      p.drawSvgPath(page, { x: f.left, y: f.top, borderColor: INK, borderWidth: 1.6 });
      for (let i = 0; i < 4; i++) p.drawCircle({ x: (f.left + f.right) / 2 + (i - 1.5) * 34, y: f.top - 14, size: 4.6, color: WHITE, borderColor: INK, borderWidth: 1.3 });
    }
    // the logo: the lime "&" key with its hard shadow, then the name
    const kx = f.left + 14, ky = (f.top + f.headY + f.key) / 2;
    const key = rounded(f.key, f.key, f.key * 0.24);
    p.drawSvgPath(key, { x: kx + 2, y: ky - 2, color: INK });
    p.drawSvgPath(key, { x: kx, y: ky, color: LIME, borderColor: INK, borderWidth: f.stroke });
    const s = (f.key * 0.62) / BOX.h;
    p.drawSvgPath(AMP, { x: kx + f.key / 2 - (BOX.x + BOX.w / 2) * s, y: ky - f.key / 2 + (BOX.y + BOX.h / 2) * s, scale: s, color: INK });
    p.drawText('Plan & Figure', { x: kx + f.key + 11, y: ky - f.key / 2 - f.brand / 3, size: f.brand, font: bold, color: INK });
    // the button under the sheet
    const b = f.link;
    const pill = rounded(b.w, b.h, b.h / 2);
    p.drawSvgPath(pill, { x: b.x + 2, y: b.y + b.h - 2, color: INK });
    p.drawSvgPath(pill, { x: b.x, y: b.y + b.h, color: LIME, borderColor: INK, borderWidth: f.stroke });
    const label = 'Open Plan & Figure';
    p.drawText(label, { x: b.x + (b.w - bold.widthOfTextAtSize(label, f.button)) / 2, y: b.y + b.h / 2 - f.button / 3, size: f.button, font: bold, color: INK });
    return pdf.save();
  })();
  sheets.set(paper, made);
  made.catch(() => sheets.delete(paper));
  return made;
}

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

  const f = frame(look.paper);
  const [stamp] = await pdf.embedPdf(await sheet(look.paper, bytes.bold));
  const date = new Date(d.made).toLocaleDateString('en-US', f.phone ? { weekday: 'short', month: 'short', day: 'numeric' } : { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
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
    const middle = (f.top + f.headY) / 2;
    page.drawText(date, { x: f.end - regular.widthOfTextAtSize(date, f.date), y: middle - f.date / 3, size: f.date, font: regular, color: SOFT });
    linkTo(page, f.left + 12, middle - f.key / 2 - 4, f.key * 5, f.key + 8);
    linkTo(page, f.link.x, f.link.y, f.link.w, f.link.h);
    row = 0;
  };
  /** Takes the next line and gives back where its words sit. A full sheet carries on to another. */
  const nextRow = () => {
    if (row >= f.rows) { newSheet(); onRow([{ text: `${name}, continued`, font: bold, size: f.more, color: SOFT }]); }
    row++;
    return f.headY - row * f.row + f.lift;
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
    const beside = side ? regular.widthOfTextAtSize(side, f.side) + 16 : 0;
    const x = dot ? f.text : f.margin + 14;
    const lines = wrap([{ text: title, font: bold, size: f.title, color: INK }], f.end - x - beside);
    lines.forEach((line, i) => {
      row += i ? 1 : 2;
      const base = f.headY - row * f.row + f.lift + 1;
      if (!i && dot) page.drawCircle({ x: f.margin + 14 + f.box / 2, y: base + f.dot, size: f.dot, color: dot, borderColor: INK, borderWidth: f.stroke });
      if (!i && side) draw([{ text: side, font: regular, size: f.side, color: SOFT }], f.end - beside + 16, base);
      draw(line, x, base);
    });
  };

  /** On a phone, an empty line sets each entry apart from the one above. At the foot of a sheet there's no need. */
  const gap = () => { if (f.phone && row < f.rows) row++; };

  let box = 0;
  const checkbox = (base: number, label: string, on: boolean) => {
    const c = form.createCheckBox(`task.${++box}`);
    c.acroField.dict.set(PDFName.of('TU'), PDFHexString.fromText(label)); // what a screen reader says
    c.addToPage(page, { x: f.margin + 14, y: base - f.drop, width: f.box, height: f.box, borderWidth: f.stroke, borderColor: INK, backgroundColor: WHITE, textColor: INK });
    if (on) c.check();
  };
  /** Empty lines to type on. They use the PDF viewer's own Helvetica, which has every letter and adds no size. */
  const spareLines = (x: number, tick: boolean) => {
    for (let i = 0; i < f.spare; i++) {
      if (tick) gap();
      if (row >= f.rows - 1) break;
      const base = nextRow();
      if (tick) checkbox(base, 'New task done', false);
      const t = form.createTextField(`line.${++box}`);
      t.acroField.dict.set(PDFName.of('TU'), PDFHexString.fromText(tick ? 'Type a new task' : 'Type a line'));
      t.addToPage(page, { x, y: base - f.lift + 2, width: f.end - x, height: f.row - 4, borderWidth: 0, backgroundColor: undefined, borderColor: undefined, textColor: INK });
      t.setFontSize(f.field);
    }
  };

  for (const l of d.lists) {
    const done = l.tasks.filter((t) => t.done).length;
    start(l.name, l.tasks.length ? `${done} of ${l.tasks.length}${f.phone ? '' : ' done'}` : 'No tasks yet', hex(look.swatch(l.color)));
    for (const [n, t] of l.tasks.entries()) {
      if (n) gap();
      const title: Run = { text: t.title, font: regular, size: f.task, color: INK };
      // the small print. On a phone: a line of its own, with the due date in bold
      const more: Run[] = f.phone
        ? detailParts(t, d.made).map((text, k) => ({ text: k ? ` · ${text}` : text, font: !k && t.due != null ? bold : regular, size: f.small, color: !k && t.due != null ? INK : SOFT }))
        : details(t, d.made) ? [{ text: clean(details(t, d.made), regular), font: regular, size: f.small, color: SOFT }] : [];
      // a task that doesn't fit on this sheet starts the next one, instead of splitting over two
      const need = wrap([title], f.end - f.text).length + (f.phone && more.length ? wrap(more, f.end - f.text).length : 0);
      if (row + need > f.rows && need < f.rows) row = f.rows;
      const at = onRow([title], { first: (b) => checkbox(b, t.title, t.done) });
      if (!more.length) continue;
      // on paper it goes at the right of the same line when it fits, otherwise on the next
      const w = widthOf(more);
      if (!f.phone && at.end + 14 + w <= f.end) draw(more, f.end - w, at.base); else onRow(more);
    }
    spareLines(f.text - 2, true);
  }

  for (const note of d.notes) {
    const x = f.margin + 14;
    const reminder = note.reminder ? `Reminder: ${when(note.reminder, d.made)}` : '';
    start(note.title || 'Untitled', f.phone ? '' : reminder);
    if (f.phone && reminder) onRow([{ text: reminder, font: regular, size: f.small, color: SOFT }], { x });
    for (const c of note.calc ?? []) onRow([{ text: `${c.expr} = `, font: mono, size: f.mono, color: SOFT }, { text: c.result, font: mono, size: f.mono, color: INK }], { x });
    if (note.calc?.length && note.body) nextRow();
    const byLine = new Map(readFormat(note.format, note.body)?.lines.map((l) => [l.n, l]));
    (note.body ? note.body.split('\n') : []).forEach((text, i) => {
      const line = byLine.get(i);
      const base: Run = { text: '', font: regular, size: f.body, color: INK };
      const runs: Run[] = [];
      let at = 0;
      for (const s of line?.s ?? []) {
        if (s.f > at) runs.push({ ...base, text: text.slice(at, s.f) });
        runs.push({
          text: text.slice(s.f, s.t), font: s.b ? bold : regular, size: s.z === 'small' ? f.bodySmall : s.z === 'large' ? f.bodyLarge : f.body,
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
    p.drawText(foot, { x: (f.phone ? f.end : f.right) - regular.widthOfTextAtSize(foot, f.page), y: f.link.y + f.link.h / 2 - f.page / 3, size: f.page, font: regular, color: SOFT });
  });
  return { data: await pdf.save(), skipped };
}
