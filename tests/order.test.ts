import { test } from 'node:test';
import assert from 'node:assert/strict';
import { between, moveTo, seed, topPosition, unordered } from '../src/lib/order.ts';

const items = (...ps: number[]) => ps.map((position, i) => ({ id: String.fromCharCode(97 + i), position }));
const apply = (list: { id: string; position: number }[], m: Map<string, number>) =>
  list.map((t) => ({ ...t, position: m.get(t.id) ?? t.position })).sort((x, y) => x.position - y.position).map((t) => t.id).join('');

test('between picks a number between neighbours, or past an end', () => {
  assert.equal(between(0, 1024), 512);
  assert.equal(between(undefined, 0), -1024);
  assert.equal(between(2048, undefined), 3072);
  assert.equal(between(undefined, undefined), 0);
});

test('a list never ordered by hand is numbered from the order on screen first', () => {
  const shown = items(0, 0, 0, 0); // a b c d, all unordered
  assert.equal(unordered(shown), true);
  const m = moveTo(shown, 'd', 0);
  assert.equal(apply(shown, m), 'dabc');
  assert.equal(m.has('a'), false, 'a already sits at 0, so it does not change');
});

test('in an ordered list only the moved task changes', () => {
  const shown = items(0, 1024, 2048, 3072);
  const m = moveTo(shown, 'a', 2);
  assert.deepEqual([...m.keys()], ['a']);
  assert.equal(apply(shown, m), 'bcad');
  assert.equal(apply(shown, moveTo(shown, 'c', 0)), 'cabd');
  assert.equal(apply(shown, moveTo(shown, 'b', 3)), 'acdb');
  assert.equal(moveTo(shown, 'b', 1).size, 0, 'dropping in place changes nothing');
});

test('new tasks in a hand-ordered list go to the top', () => {
  assert.equal(topPosition(items(0, 1024)), -1024);
  assert.equal(topPosition([]), 0);
  assert.equal(seed(items(5, 1)).get('b'), 1024);
});
