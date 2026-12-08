// Reads one character's outline from a TrueType font and prints it as an SVG path (font units, y down, origin at the
// baseline). Used once to turn the brand's "&" (Bricolage Grotesque ExtraBold) into a shape, so logos and favicons
// look the same everywhere, with no font to load. Run: node scripts/glyph-path.mjs <font.ttf> <char>
import { readFileSync } from 'node:fs';

export function glyphPath(fontFile, char) {
  const b = readFileSync(fontFile);
  const u16 = (o) => b.readUInt16BE(o), i16 = (o) => b.readInt16BE(o), u32 = (o) => b.readUInt32BE(o);
  const tables = {};
  for (let i = 0, n = u16(4); i < n; i++) { const r = 12 + i * 16; tables[b.toString('latin1', r, r + 4)] = u32(r + 8); }
  const head = tables.head, unitsPerEm = u16(head + 18), longLoca = i16(head + 50) === 1;
  // cmap, format 4 (Unicode BMP)
  const cmap = tables.cmap; let sub = 0;
  for (let i = 0; i < u16(cmap + 2); i++) {
    const r = cmap + 4 + i * 8;
    if (u16(r) === 3 && u16(r + 2) === 1) sub = cmap + u32(r + 4);
  }
  if (!sub || u16(sub) !== 4) throw new Error('no format 4 cmap');
  const code = char.codePointAt(0), segX2 = u16(sub + 6), ends = sub + 14, starts = ends + segX2 + 2;
  const deltas = starts + segX2, offs = deltas + segX2;
  let gid = 0;
  for (let s = 0; s < segX2 / 2; s++) {
    if (code > u16(ends + s * 2) || code < u16(starts + s * 2)) continue;
    const ro = u16(offs + s * 2);
    gid = ro === 0 ? (code + i16(deltas + s * 2)) & 0xffff : u16(offs + s * 2 + ro + (code - u16(starts + s * 2)) * 2);
    break;
  }
  const loca = tables.loca, at = (g) => (longLoca ? u32(loca + g * 4) : u16(loca + g * 2) * 2);
  const g = tables.glyf + at(gid);
  const nContours = i16(g);
  if (nContours < 0) throw new Error('composite glyphs are not supported');
  const box = { xMin: i16(g + 2), yMin: i16(g + 4), xMax: i16(g + 6), yMax: i16(g + 8) };
  const endPts = Array.from({ length: nContours }, (_, i) => u16(g + 10 + i * 2));
  const n = endPts[nContours - 1] + 1;
  let p = g + 10 + nContours * 2; p += 2 + u16(p);
  const flags = [];
  while (flags.length < n) { const f = b[p++]; flags.push(f); if (f & 8) { let r = b[p++]; while (r--) flags.push(f); } }
  const read = (short, same) => {
    const out = []; let v = 0;
    for (const f of flags) {
      if (f & short) { const d = b[p++]; v += f & same ? d : -d; } else if (!(f & same)) { v += i16(p); p += 2; }
      out.push(v);
    }
    return out;
  };
  const xs = read(2, 16), ys = read(4, 32);
  const pts = xs.map((x, i) => ({ x, y: -ys[i], on: !!(flags[i] & 1) }));
  const f = (v) => +v.toFixed(1);
  let d = '', start = 0;
  for (const end of endPts) {
    const c = pts.slice(start, end + 1); start = end + 1;
    // start on an on-curve point (or the midpoint of two off-curve ones)
    let k = c.findIndex((q) => q.on);
    const first = k >= 0 ? c[k] : { x: (c[0].x + c[1].x) / 2, y: (c[0].y + c[1].y) / 2, on: true };
    if (k < 0) k = 0;
    const ring = [...c.slice(k + 1), ...c.slice(0, k + 1)];
    d += `M${f(first.x)} ${f(first.y)}`;
    let ctrl = null;
    for (const q of ring) {
      if (q.on) { d += ctrl ? `Q${f(ctrl.x)} ${f(ctrl.y)} ${f(q.x)} ${f(q.y)}` : `L${f(q.x)} ${f(q.y)}`; ctrl = null; }
      else if (ctrl) { const m = { x: (ctrl.x + q.x) / 2, y: (ctrl.y + q.y) / 2 }; d += `Q${f(ctrl.x)} ${f(ctrl.y)} ${f(m.x)} ${f(m.y)}`; ctrl = q; }
      else ctrl = q;
    }
    if (ctrl) d += `Q${f(ctrl.x)} ${f(ctrl.y)} ${f(first.x)} ${f(first.y)}`;
    d += 'Z';
  }
  return { d, unitsPerEm, box };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [font, ch] = process.argv.slice(2);
  console.log(JSON.stringify(glyphPath(font, ch)));
}
