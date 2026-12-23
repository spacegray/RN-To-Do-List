import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { detailParts, fileName, toAssistant, toPlainText, type ExportDoc } from '../src/lib/exportDocs.ts';
import { isAppleTouch } from '../src/lib/appleTouch.ts';
import { toPdf } from '../src/lib/exportPdf.ts';
import { fromDoc } from '../src/lib/noteFormat.ts';

const at = (d: number, h = 0, m = 0) => new Date(2026, 11, d, h, m).getTime();
const note = fromDoc({ type: 'doc', content: [
  { type: 'paragraph', content: [{ type: 'text', text: 'Bring the ' }, { type: 'text', text: 'signed copy', marks: [{ type: 'bold' }] }, { type: 'text', text: ' and ' }, { type: 'text', text: 'highlighted pages', marks: [{ type: 'hilite', attrs: { name: 'lime' } }] }] },
  { type: 'paragraph', attrs: { align: 'center' }, content: [{ type: 'text', text: 'Violet and large', marks: [{ type: 'tone', attrs: { name: 'violet' } }, { type: 'size', attrs: { name: 'large' } }] }] },
  { type: 'paragraph', content: [{ type: 'text', text: 'slanted', marks: [{ type: 'italic' }] }, { type: 'text', text: ' ' }, { type: 'text', text: 'crossed out', marks: [{ type: 'strike' }] }] },
] });
const doc: ExportDoc = {
  made: at(23, 10),
  lists: [{ name: 'Café run', color: 'coral', tasks: [
    { title: 'Lunch', done: false, due: at(25, 12), priority: 'high', tag: 'home' },
    { title: 'Buy bread', done: true, due: null, priority: 'normal', tag: null },
  ] }],
  notes: [{ title: 'Meeting', ...note, calc: [{ expr: '1,250 × 0.2', result: '250' }], reminder: at(24, 9, 30) }],
};

test('plain text reads like a list, with full dates', () => {
  const text = toPlainText(doc);
  assert.match(text, /^CAFÉ RUN\n\n\[ \] Lunch \(due Fri, Dec 25, 12:00 pm, high priority, #home\)\n\[x\] Buy bread\n/);
  assert.match(text, /MEETING\n\n1,250 × 0\.2 = 250\n\nBring the signed copy and highlighted pages\n/);
  assert.match(text, /Reminder: Thu, Dec 24, 9:30 am\n$/);
});

test('the assistant version explains itself and keeps exact dates', () => {
  const text = toAssistant(doc, 'America/Los_Angeles');
  assert.match(text, /^This is a to-do list and a note from my planner, Plan & Figure, as of Wednesday, 2026-12-23 10:00\./);
  assert.match(text, /America\/Los_Angeles time zone/);
  assert.match(text, /## To-do list: Café run\n\n1 to do, 1 done\n\n- \[ \] Lunch \(due: 2026-12-25 12:00; priority: high; tag: home\)\n- \[x\] Buy bread/);
  assert.match(text, /Bring the \*\*signed copy\*\* and/);
});

test('files are named after the one list or note', () => {
  assert.equal(fileName({ ...doc, made: at(23, 7, 5), notes: [] }, 'pdf'), 'cafe-run-2026-12-23-0705.pdf');
  assert.equal(fileName({ ...doc, made: at(23, 19, 31), lists: [...doc.lists, ...doc.lists] }, 'txt'), 'lists-2026-12-23-1931.txt');
  assert.equal(fileName({ made: at(23), lists: [], notes: [{ ...doc.notes[0], title: '🎉' }] }, 'md'), 'notes-2026-12-23-0000.md');
});

test('iPhones and iPads save through the share sheet, computers and Android download', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
  assert.equal(isAppleTouch({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 }), true);
  assert.equal(isAppleTouch({ userAgent: mac, maxTouchPoints: 5 }), true); // an iPad
  assert.equal(isAppleTouch({ userAgent: mac, maxTouchPoints: 0 }), false);
  assert.equal(isAppleTouch({ userAgent: 'Mozilla/5.0 (Linux; Android 15)', maxTouchPoints: 5 }), false);
});

const ttf = (path: string) => new Uint8Array(readFileSync(new URL(`../node_modules/@expo-google-fonts/${path}`, import.meta.url)));
const fonts = {
  regular: ttf('bricolage-grotesque/500Medium/BricolageGrotesque_500Medium.ttf'), bold: ttf('bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf'),
  mono: ttf('jetbrains-mono/400Regular/JetBrainsMono_400Regular.ttf'),
};
const look = { swatch: () => '#FF5E57', tone: { violet: '#4326E8' }, hilite: { lime: '#DDF56E' }, paper: 'letter' as const };

test('the PDF has one tickable box per task, already ticked when done', async () => {
  const { data, skipped } = await toPdf(doc, fonts, look);
  assert.equal(skipped, false);
  if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, data);
  const back = await PDFDocument.load(data);
  const form = back.getForm();
  const names = form.getFields().map((f) => f.getName());
  assert.deepEqual([form.getCheckBox('task.1').isChecked(), form.getCheckBox('task.2').isChecked()], [false, true]);
  // the lines left over can be typed on: ten with a box under the list, ten without under the note
  assert.equal(names.filter((n) => n.startsWith('task.')).length, 12);
  assert.equal(names.filter((n) => n.startsWith('line.')).length, 20);
  assert.equal(back.getPageCount(), 2);
  assert.ok(data.length < 60_000, `${data.length} bytes`);
});

test('the phone version fits a phone screen and keeps the same boxes', async () => {
  const today = { ...doc.lists[0].tasks[0], title: 'Send the invoice', due: at(23, 14) };
  assert.deepEqual(detailParts(today, doc.made), ['Today, Dec 23, 2:00 pm', 'High', '#home']);
  assert.deepEqual(detailParts(doc.lists[0].tasks[1], doc.made), []);
  const tasks = [today, ...doc.lists[0].tasks];
  const { data } = await toPdf({ ...doc, lists: [{ ...doc.lists[0], tasks }] }, fonts, { ...look, paper: 'phone' });
  if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT.replace('.pdf', '-phone.pdf'), data);
  const back = await PDFDocument.load(data);
  assert.equal(back.getPage(0).getWidth(), 390);
  assert.equal(back.getPageCount(), 2);
  const names = back.getForm().getFields().map((f) => f.getName());
  assert.equal(names.filter((n) => n.startsWith('task.')).length, 3 + 5);
  assert.equal(names.filter((n) => n.startsWith('line.')).length, 5 + 5);
  // an empty line sits between entries: boxes are two lines apart, plus one for each line of details
  const boxes = [1, 2, 3, 4].map((n) => back.getForm().getCheckBox(`task.${n}`).acroField.getWidgets()[0].getRectangle().y);
  assert.deepEqual(boxes.slice(1).map((y, i) => Math.round((boxes[i] - y) / 30)), [3, 3, 2]);
  // a long list carries on over more sheets, with every task still there
  const many = Array.from({ length: 40 }, (_, i) => ({ ...today, title: `Task ${i + 1} with a name that wraps onto another line` }));
  const long = await toPdf({ ...doc, notes: [], lists: [{ ...doc.lists[0], tasks: many }] }, fonts, { ...look, paper: 'phone' });
  if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT.replace('.pdf', '-phone-long.pdf'), long.data);
  assert.ok((await PDFDocument.load(long.data)).getForm().getFields().filter((f) => f.getName().startsWith('task.')).length >= 40);
});

test('long lists, long words and emoji all fit on the pages', async () => {
  const tasks = Array.from({ length: 90 }, (_, i) => ({ ...doc.lists[0].tasks[i % 2], title: i === 3 ? 'x'.repeat(300) : i === 4 ? 'Party 🎉 for 花子' : `Task ${i + 1} with a title that is long enough to wrap onto a second line on the page` }));
  const { data, skipped } = await toPdf({ ...doc, lists: [{ ...doc.lists[0], tasks }] }, fonts, look);
  assert.equal(skipped, true);
  if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT.replace('.pdf', '-long.pdf'), data);
  const back = await PDFDocument.load(data);
  assert.ok(back.getPageCount() > 3);
  assert.equal(back.getForm().getFields().filter((f) => f.getName().startsWith('task.')).length >= 90, true);
});
