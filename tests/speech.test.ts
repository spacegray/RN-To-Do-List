import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendSpoken, dictation, readResults } from '../src/lib/speechText.ts';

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

test('spoken words are handed over when the talking stops', () => {
  const d = dictation(() => {});
  d.start('');
  assert.equal(d.hear({ settled: '', guess: 'buy' }), 'buy');
  assert.equal(d.hear({ settled: 'buy milk', guess: '' }), 'buy milk');
  assert.equal(d.finish(), 'buy milk');
  assert.equal(d.finish(), null);
  d.start('Call');
  assert.equal(d.finish(), 'Call'); // nothing heard: what was typed is still there
});

test('words already saved do not come back', () => {
  let hushed = 0;
  const d = dictation(() => { hushed++; assert.equal(d.finish(), null); }); // the microphone reports its end right away
  d.drop();
  assert.equal(hushed, 0); // another field's microphone is left alone
  d.start('');
  d.hear({ settled: 'buy milk', guess: '' });
  d.drop();
  assert.equal(hushed, 1);
  assert.equal(d.hear({ settled: 'buy milk and eggs', guess: '' }), null);
  assert.equal(d.listening(), false);
});
