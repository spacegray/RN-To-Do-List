import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildExport, csvCell, exportFile, toCSV, toJSON, toMarkdown } from '../src/lib/exportData.ts';

const at = (d: number, h = 0) => new Date(2026, 11, d, h).getTime();
const t = (listId: string, title: string, extra: Record<string, unknown> = {}) => ({
  listId, title, done: false, due: null, priority: 'normal', tag: null, createdAt: at(1), completedAt: null, ...extra,
});
const data = buildExport({
  from: 'account', now: at(1, 10), account: { email: 'lena@example.com', name: 'Lena' }, settings: { theme: 'dark' },
  lists: [
    { id: 'old', name: 'Beach packing', color: 'taupe', kind: 'personal', position: 0, archivedAt: at(1), createdAt: 1 },
    { id: 'g', name: 'Groceries', color: 'lime', kind: 'personal', position: 1, archivedAt: null, createdAt: 2 },
    { id: 'w', name: 'Work', color: 'sky', kind: 'work', position: 0, archivedAt: null, createdAt: 3 },
  ],
  tasks: [t('g', 'bread', { done: true, completedAt: at(2) }), t('g', 'milk'), t('w', 'Email Sam, re: "deck"', { due: at(3, 14), priority: 'high', tag: 'work' })],
  notes: [{ title: 'Café invoice', body: 'Rush fee', calc: [{ expr: '1,250 × 0.2', result: '250' }], reminder: null, pinned: true, createdAt: 1, changedAt: 2 }],
});

test('lists come in order, saved last, with their tasks open-first', () => {
  assert.deepEqual(data.lists.map((l) => l.name), ['Work', 'Groceries', 'Beach packing']);
  assert.deepEqual(data.lists[1].tasks.map((x) => x.title), ['milk', 'bread']);
  assert.equal(data.lists[2].saved, true);
});

test('Markdown reads like checklists and notes', () => {
  const md = toMarkdown(data);
  assert.match(md, /^# Plan & Figure export · Dec 1, 2026/);
  assert.match(md, /## Groceries\n\n- \[ \] milk\n- \[x\] bread/);
  assert.match(md, /- \[ \] Email Sam, re: "deck" \(due 2026-12-03 14:00 · high priority · #work\)/);
  assert.match(md, /## Beach packing \(saved\)\n\n_No tasks_/);
  assert.match(md, /### Café invoice 📌\n\nRush fee\n\n {4}1,250 × 0.2 = 250/);
});

test('CSV has one row per task, quoted safely', () => {
  const lines = toCSV(data).trim().split('\r\n');
  assert.equal(lines[0], 'list,title,done,due,priority,tag,added,completed,saved list');
  assert.equal(lines.length, 4);
  assert.equal(lines[1], 'Work,"Email Sam, re: ""deck""",no,2026-12-03 14:00,high,work,2026-12-01,,no');
});

test('CSV cells never run as spreadsheet formulas', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('+1 call'), "'+1 call");
  assert.equal(csvCell('-5 kg'), "'-5 kg");
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('   =cmd|calc'), "'   =cmd|calc", 'spaces before a formula do not hide it');
  assert.equal(csvCell('\tTabbed'), "'\tTabbed");
  assert.equal(csvCell('a = b'), 'a = b', 'an equals sign later on is fine');
});

test('JSON keeps everything, with readable dates', () => {
  const j = JSON.parse(toJSON(data));
  assert.equal(j.from, 'account');
  assert.equal(j.account.email, 'lena@example.com');
  assert.equal(j.settings.theme, 'dark');
  assert.equal(j.lists[0].tasks[0].due, new Date(at(3, 14)).toISOString());
  assert.equal(j.notes[0].calc[0].result, '250');
});

test('files are named by date', () => {
  assert.equal(exportFile(data, 'md').name, 'plan-and-figure-export-2026-12-01.md');
  assert.equal(exportFile(data, 'csv').type, 'text/csv');
});
