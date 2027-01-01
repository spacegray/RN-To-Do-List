import test from 'node:test';
import assert from 'node:assert/strict';
import { askAgain } from '../src/lib/askAgain.ts';

const quick = { tries: 3, ms: 20, rest: 1 };

test('a stuck request is dropped and asked again', async () => {
  let n = 0;
  let dropped = false;
  const got = await askAgain((signal) => {
    n += 1;
    if (n > 1) return Promise.resolve('ok');
    signal.addEventListener('abort', () => { dropped = true; });
    return new Promise<string>(() => {});
  }, quick);
  assert.deepEqual([got, n, dropped], ['ok', 2, true]);
});

test('a good answer is asked for once, and it stops after the last try', async () => {
  let n = 0;
  assert.equal(await askAgain(async () => { n += 1; return 7; }, quick), 7);
  assert.equal(n, 1);
  n = 0;
  await assert.rejects(askAgain(async () => { n += 1; throw new Error(`no ${n}`); }, quick), /no 3/);
  assert.equal(n, 3);
});
