import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEDGER_FONTS, ledgerStyle } from '../src/theme/ledger.ts';
import { LEDGER_FILL, ledgerPick } from '../src/theme/tokens.ts';
import { contrast } from '../src/theme/accents.ts';
import { BLANK, isSheet, keepForm, newForm, readForm } from '../src/lib/noteForm.ts';

test('Ledger thins lines, squares corners and drops hard shadows', () => {
  assert.deepEqual(
    ledgerStyle({ borderWidth: 2, borderTopWidth: 2, borderRadius: 18, boxShadow: '4px 4px 0px #111', padding: 14 }),
    { borderWidth: 1, borderTopWidth: 1, borderRadius: 9, padding: 14 },
  );
  assert.equal(ledgerStyle({ borderRadius: 999 }).borderRadius, 9);
  assert.equal(ledgerStyle({ borderRadius: 4 }).borderRadius, 4);
  assert.equal(ledgerStyle({ borderWidth: 0 }).borderWidth, 0);
});

test('small round things stay round', () => {
  assert.equal(ledgerStyle({ width: 10, height: 10, borderRadius: 5 }).borderRadius, 5);
  assert.equal(ledgerStyle({ width: 28, height: 28, borderRadius: 14 }).borderRadius, 14);
  assert.equal(ledgerStyle({ width: 40, height: 40, borderRadius: 20 }).borderRadius, 9);
  assert.equal(ledgerStyle({ borderRadius: 22 }).borderRadius, 14); // a panel
});

test('every font the app uses has a Ledger one', () => {
  const tokens = readFileSync(new URL('../src/theme/tokens.ts', import.meta.url), 'utf8');
  const used = tokens.match(/'(Bricolage|JetBrains)\w+'/g)!.map((f) => f.slice(1, -1));
  assert.ok(used.length >= 6);
  for (const f of used) assert.match(LEDGER_FONTS[f] ?? '', /^CreatoDisplay-/, f);
  assert.equal(ledgerStyle({ fontFamily: used[0] }).fontFamily, LEDGER_FONTS[used[0]]);
});

test("Ledger's own colors are readable on every page, light and dark", () => {
  const tokens = readFileSync(new URL('../src/theme/tokens.ts', import.meta.url), 'utf8');
  for (const name of ['ledgerLight', 'ledgerDark', 'ledgerPanel']) {
    const block = tokens.split(`export const ${name}`)[1].split('\n};')[0];
    const hex = (k: string) => block.match(new RegExp(`\\b${k}: '(#[0-9A-Fa-f]{6})'`))![1];
    for (const page of ['bg', 'card', 'cardAlt', 'taupe', 'paper']) {
      for (const text of ['ink', 'muted', 'danger', 'violet']) assert.ok(contrast(hex(text), hex(page)) >= 4.5, `${name}: ${text} on ${page}`);
    }
  }
});

test('Docs shows template sheets, not plain notes', () => {
  const { form, body } = newForm('trip');
  assert.equal(isSheet({ form, body }), true);
  assert.equal(isSheet({ form: null, body }), false);
  // a blank sheet is a doc whatever is written on it, and opens as plain paper
  assert.equal(isSheet({ form: BLANK, body: 'anything' }), true);
  assert.equal(readForm(BLANK, 'anything'), null);
  assert.equal(keepForm(JSON.parse(JSON.stringify(BLANK)), 'x'), BLANK);
  assert.equal(isSheet({ form, body: 'rewritten somewhere else' }), false);
});

test('someone who never picked colors gets the new ones', () => {
  assert.deepEqual(ledgerPick(['#1b1c1f', '#5c5e66']), LEDGER_FILL);
  assert.deepEqual(ledgerPick(['#1F3B3A', '#A9C9C1']), ['#1F3B3A', '#A9C9C1']);
});
