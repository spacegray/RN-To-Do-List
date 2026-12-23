import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendSpoken, readResults } from '../src/lib/speechText.ts';

test('settled words and guesses are kept apart', () => {
  assert.deepEqual(readResults([]), { settled: '', guess: '' });
  assert.deepEqual(readResults([{ final: true, text: 'call mom ' }, { final: false, text: ' friday at' }, { final: false, text: 'noon' }]), { settled: 'call mom', guess: 'friday at noon' });
  assert.deepEqual(readResults([{ final: true, text: 'call mom' }, { final: true, text: ' friday' }]), { settled: 'call mom friday', guess: '' });
});

test('spoken words follow what was typed', () => {
  assert.equal(appendSpoken('', 'buy milk'), 'buy milk');
  assert.equal(appendSpoken('Buy', 'milk'), 'Buy milk');
  assert.equal(appendSpoken('Buy ', 'milk'), 'Buy milk');
  assert.equal(appendSpoken('line one\n', 'milk'), 'line one\nmilk');
  assert.equal(appendSpoken('Buy', ''), 'Buy');
});
