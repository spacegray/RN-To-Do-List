import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTask } from '../src/lib/parseTask.ts';

const now = new Date(2026, 11, 23, 9, 0); // a Wednesday, 9 am
const at = (s: string, from = now) => { const p = parseTask(s, from); return [p.title, p.due && new Date(p.due).toString().slice(0, 21)]; };

test('noon means 12 pm', () => {
  assert.deepEqual(at('Lunch Friday noon'), ['Lunch', 'Fri Dec 25 2026 12:00']);
  assert.deepEqual(at('Lunch with Sam at noon'), ['Lunch with Sam', 'Wed Dec 23 2026 12:00']);
  assert.deepEqual(at('Send draft by 12 noon tomorrow'), ['Send draft', 'Thu Dec 24 2026 12:00']);
  // already past noon: the next one
  assert.deepEqual(at('Walk noon', new Date(2026, 11, 23, 15, 0)), ['Walk', 'Thu Dec 24 2026 12:00']);
});

test('noon stays in the title when it is not a time', () => {
  assert.deepEqual(at('Plan the afternoon'), ['Plan the afternoon', null]);
  assert.deepEqual(at('Ask about noon'), ['Ask about noon', null]);
  assert.deepEqual(at('Noon prep 11am'), ['Noon prep', 'Wed Dec 23 2026 11:00']);
});
