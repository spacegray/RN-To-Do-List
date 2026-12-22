import test from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, formatToSend, fromDoc, noteMarkdown, readFormat, toDoc, type NoteFormat } from '../src/lib/noteFormat.ts';
import { noteToRow, rowToNote, keepNoteDevice, type LocalNote } from '../src/lib/sync.ts';
import { noteInk } from '../src/theme/tokens.ts';

const body = 'Trip plan\n\nLeave by 9 am';
const format: NoteFormat = {
  v: 1, h: fingerprint(body),
  lines: [{ n: 0, a: 'center', s: [{ f: 0, t: 4, b: 1, z: 'large' }, { f: 4, t: 9, z: 'large', c: 'violet' }] }, { n: 2, s: [{ f: 9, t: 13, i: 1, x: 1, m: 'lime' }] }],
};

test('formatting survives a trip through the editor, blank lines included', () => {
  assert.deepEqual(fromDoc(toDoc(body, format)), { body, format });
  assert.deepEqual(fromDoc(toDoc('', null)), { body: '', format: null });
  assert.deepEqual(fromDoc(toDoc('plain\n', null)), { body: 'plain\n', format: null });
});

test('formatting made for other text is ignored', () => {
  assert.equal(readFormat(format, body + '!'), null);
  assert.equal(toDoc('Edited elsewhere', format).content![0].content![0].marks, undefined);
});

test('unknown, overlapping and out-of-range formatting is dropped', () => {
  const h = fingerprint('hello');
  const s = [{ f: 0, t: 2, c: 'url(evil)' }, { f: 0, t: 3, b: 1, z: '900px' }, { f: 2, t: 4, i: 1 }, { f: 4, t: 99, b: 1 }, null];
  assert.deepEqual(readFormat({ v: 1, h, lines: [{ n: 0, a: 'justify', s }, { n: 7, a: 'right' }] }, 'hello'), { v: 1, h, lines: [{ n: 0, s: [{ f: 0, t: 3, b: 1 }] }] });
  for (const bad of [null, 'x', [], { v: 2, h, lines: [] }, { v: 1, h, lines: 'x' }]) assert.equal(readFormat(bad, 'hello'), null);
});

test('line breaks inside a pasted paragraph become lines with the same alignment', () => {
  const r = fromDoc({ content: [{ type: 'paragraph', attrs: { align: 'right' }, content: [{ type: 'text', text: 'a' }, { type: 'hardBreak' }, { type: 'text', text: 'b' }] }] });
  assert.equal(r.body, 'a\nb');
  assert.deepEqual(r.format!.lines, [{ n: 0, a: 'right' }, { n: 1, a: 'right' }]);
});

test('Markdown keeps bold, italic and crossed out, with the spaces outside the marks', () => {
  const text = 'Book the train first';
  const f = { v: 1, h: fingerprint(text), lines: [{ n: 0, s: [{ f: 0, t: 5, b: 1 }, { f: 9, t: 12, b: 1, c: 'red' }, { f: 12, t: 15, b: 1 }, { f: 15, t: 20, x: 1, i: 1 }] }] };
  assert.equal(noteMarkdown(text, f), '**Book** the **train** ~~*first*~~');
  assert.equal(noteMarkdown(text, null), text);
});

test('formatting syncs, and formatting elsewhere counts as an edit', () => {
  const n: LocalNote = { id: 'x', title: 'T', body, format, calc: null, reminder: null, pinned: false, createdAt: 1000, changedAt: 2000, updatedAt: 2000, notifId: null, fired: false };
  assert.deepEqual(rowToNote(noteToRow(n, 'user')).item.format, format);
  assert.equal(noteToRow({ ...n, body: 'changed' }, 'user').format, null);
  assert.equal(keepNoteDevice({ ...n, format: null, updatedAt: 9000 }, n).updatedAt, 9000);
  assert.equal(keepNoteDevice({ ...n, updatedAt: 9000 }, n).updatedAt, 2000);
});

test('absurdly large formatting is not sent', () => {
  const text = 'ab'.repeat(4000);
  const s = Array.from({ length: 4000 }, (_, i) => ({ f: i * 2, t: i * 2 + 1, b: 1 as const }));
  assert.equal(formatToSend({ v: 1, h: fingerprint(text), lines: [{ n: 0, s }] }, text), null);
});

test('every text color is readable on the page and on every highlight', () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const [mode, page, ink] of [['light', '#FFFDF6', '#111111'], ['dark', '#15131D', '#F4F1EA']] as const) {
    for (const [name, tone] of [...Object.entries(noteInk[mode].tone), ['ink', ink]]) {
      for (const [on, back] of [...Object.entries(noteInk[mode].hilite), ['page', page]]) {
        assert.ok(ratio(tone, back) >= 4.5, `${mode}: ${name} on ${on} is ${ratio(tone, back).toFixed(2)}`);
      }
    }
  }
});
