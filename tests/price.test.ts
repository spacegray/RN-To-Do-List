import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finalPrice, MAX_DISCOUNT, MAX_TAX, percentOf, priceLine, typedPercent } from '../src/lib/price.ts';

test('takes the discount off first, then adds tax to what is left', () => {
  assert.deepEqual(finalPrice(80, 25, 7.75), { price: 8000, off: 2000, sale: 6000, tax: 465, total: 6465 });
  assert.deepEqual(finalPrice(19.99, 0, 0), { price: 1999, off: 0, sale: 1999, tax: 0, total: 1999 });
  assert.equal(finalPrice(49.99, 100, 9.5).total, 0);
  assert.equal(finalPrice(1.005, 0, 0).price, 101);
});

test('the parts always add up to the total', () => {
  for (const [a, d, t] of [[33.33, 15, 8.875], [0.01, 50, 7.53], [1234.56, 12.5, 10.11]]) {
    const p = finalPrice(a, d, t);
    assert.equal(p.price - p.off + p.tax, p.total);
    assert.ok(Object.values(p).every(Number.isInteger));
  }
});

test('percent boxes take only percents', () => {
  assert.equal(typedPercent('25%', MAX_DISCOUNT), '25');
  assert.equal(typedPercent('7,5', MAX_TAX), '7.5');
  assert.equal(typedPercent('', MAX_TAX), '');
  assert.equal(typedPercent('.', MAX_TAX), '.');
  for (const bad of ['101', '-5', '1e1', 'ten', '1.2.3', '1.2345']) assert.equal(typedPercent(bad, MAX_DISCOUNT), null);
  assert.equal(typedPercent('31', MAX_TAX), null);
  assert.deepEqual(['', '.', '7.'].map(percentOf), [0, 0, 7]);
});

test('the tape says how it was worked out', () => {
  assert.deepEqual(priceLine(finalPrice(1250, 25, 7.75), 25, 7.75), { expr: '1,250 − 25% + 7.75% tax', result: '1,010.16' });
  assert.deepEqual(priceLine(finalPrice(50, 0, 0), 0, 0), { expr: '50', result: '50' });
});
