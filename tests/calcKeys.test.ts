import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLit, keyAction, keys } from '../src/lib/calcKeys.ts';
import { calcReducer, displayValue, initialCalc } from '../src/lib/calc.ts';

test('the keyboard types a sum', () => {
  let s = initialCalc;
  for (const key of ['1', '2', '0', '*', '3', 'Enter']) s = calcReducer(s, keyAction({ key })!);
  assert.equal(displayValue(s), '360');
});

test('shortcuts and other keys are left alone, apart from undo', () => {
  assert.equal(keyAction({ key: 'c', metaKey: true }), null);
  assert.equal(keyAction({ key: '1', altKey: true }), null);
  assert.equal(keyAction({ key: 'a' }), null);
  assert.equal(keyAction({ key: 'toString' }), null);
  assert.deepEqual(keyAction({ key: 'Z', ctrlKey: true }), { type: 'undo' });
});

test('an operator stays lit until the next number', () => {
  const plus = keys.find((k) => k.label === '+')!;
  let s = calcReducer(calcReducer(initialCalc, { type: 'digit', digit: '5' }), { type: 'op', op: '+' });
  assert.equal(isLit(plus, s), true);
  assert.equal(isLit(keys.find((k) => k.label === '×')!, s), false);
  s = calcReducer(s, { type: 'digit', digit: '2' });
  assert.equal(isLit(plus, s), false);
});
