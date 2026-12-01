import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAllById } from '../src/lib/pages.ts';

const ids = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i).padStart(6, '0') }));
// a fake table that answers like the API: rows after `after`, in id order, at most `cap` of them
const api = (rows: { id: string }[], cap = 1000) => {
  const asked: (string | null)[] = [];
  const page = async (after: string | null) => { asked.push(after); return { data: rows.filter((r) => after == null || r.id > after).slice(0, cap), error: null }; };
  return { asked, page };
};

test('reads every row across pages, past the 1,000-row cap', async () => {
  const { asked, page } = api(ids(2345));
  const rows = await readAllById(page);
  assert.equal(rows.length, 2345);
  assert.equal(new Set(rows.map((r) => r.id)).size, 2345, 'no row twice');
  assert.deepEqual(asked, [null, '000999', '001999']);
});

test('an exact multiple of the page size ends on an empty page', async () => {
  const rows = await readAllById(api(ids(2000)).page);
  assert.equal(rows.length, 2000);
});

test('a row deleted between pages does not push a live row out', async () => {
  const table = ids(1500);
  let calls = 0;
  const rows = await readAllById(async (after) => {
    if (++calls === 2) table.splice(10, 1); // another device deletes an early row after page 1
    return { data: table.filter((r) => after == null || r.id > after).slice(0, 1000), error: null };
  });
  assert.equal(rows.length, 1500, 'every row that was live when read is in the result');
});

test('an error on any page stops and is thrown', async () => {
  await assert.rejects(readAllById(async (after) => (after == null ? { data: ids(1000), error: null } : { data: null, error: new Error('offline') })), /offline/);
});
