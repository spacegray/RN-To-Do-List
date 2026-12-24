import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageOnly } from '../src/lib/visits.ts';

test('a counted visit never carries a task, a sign-in code or anything else after the page', () => {
  assert.equal(pageOnly('https://planandfigure.com/?task=abc-123'), 'https://planandfigure.com/');
  assert.equal(pageOnly('https://planandfigure.com/?code=secret&x=1#access_token=secret'), 'https://planandfigure.com/');
  assert.equal(pageOnly('https://me:pw@planandfigure.com/notes?tab=2'), 'https://planandfigure.com/notes');
  assert.equal(pageOnly('not an address'), null);
});
