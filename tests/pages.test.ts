import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAll } from '../src/lib/pages.ts';

const table = Array.from({ length: 2345 }, (_, i) => i);
const api = (cap = 1000) => {
  const asked: [number, number][] = [];
  const page = async (from: number, to: number) => { asked.push([from, to]); return { data: table.slice(from, Math.min(to + 1, from + cap)), error: null }; };
  return { asked, page };
};

test('reads every row across pages, past the 1,000-row cap', async () => {
  const { asked, page } = api();
  const rows = await readAll(page);
  assert.equal(rows.length, 2345);
  assert.equal(new Set(rows).size, 2345, 'no row twice');
  assert.deepEqual(asked, [[0, 999], [1000, 1999], [2000, 2999]]);
});

test('an exact multiple of the page size ends on an empty page', async () => {
  const exact = Array.from({ length: 2000 }, (_, i) => i);
  const rows = await readAll(async (a, b) => ({ data: exact.slice(a, b + 1), error: null }));
  assert.equal(rows.length, 2000);
});

test('an error on any page stops and is thrown', async () => {
  await assert.rejects(readAll(async (a) => (a === 0 ? { data: table.slice(0, 1000), error: null } : { data: null, error: new Error('offline') })), /offline/);
});
