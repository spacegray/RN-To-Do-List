import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tipBill, tipLine, tipSplit } from '../src/lib/tip.ts';
import { SPLIT, totals } from '../src/lib/noteForm.ts';

test('works out the tip, the total and each share in whole cents', () => {
  assert.deepEqual(tipSplit(84, 20, 3), { bill: 8400, tip: 1680, total: 10080, each: 3360, even: true });
  assert.deepEqual(tipSplit(100, 0, 3), { bill: 10000, tip: 0, total: 10000, each: 3334, even: false });
  assert.equal(tipSplit(1.005, 0, 1).bill, 101);
  for (const [amount, percent, people] of [[33.33, 18, 7], [0.01, 25, 20], [1234.56, 15, 2]]) {
    const t = tipSplit(amount, percent, people);
    assert.ok(t.each * people >= t.total && (t.each - 1) * people < t.total);
  }
});

test('the tape says how it was worked out', () => {
  assert.deepEqual(tipLine(tipSplit(1250, 20, 4), 20, 4), { expr: '1,250 + 20% tip ÷ 4', result: '375' });
  assert.deepEqual(tipLine(tipSplit(50, 0, 1), 0, 1), { expr: '50', result: '50' });
});

test('the bill it makes adds up to the same total, with no tax added', () => {
  const t = tipSplit(84.5, 18, 3);
  const { form } = tipBill(t, 18, 3);
  assert.deepEqual([form.a[SPLIT.total], form.a[SPLIT.tax], form.a[SPLIT.tip], form.g[0].length], ['84.5', '', '18', 3]);
  assert.ok(JSON.stringify(totals(form)).includes('$99.71'));
});
