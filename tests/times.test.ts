import test from 'node:test';
import assert from 'node:assert/strict';
import { finishTime, readTime, sayTime, suggestTimes } from '../src/lib/times.ts';
import { parseTask } from '../src/lib/parseTask.ts';

test('a half-typed time suggests the likely ones first', () => {
  assert.deepEqual(suggestTimes('7'), ['7:00 pm', '7:30 pm', '7:00 am', '7:30 am']);
  assert.deepEqual(suggestTimes('9'), ['9:00 am', '9:30 am', '9:00 pm', '9:30 pm']);
  assert.deepEqual(suggestTimes('12'), ['12:00 pm', '12:30 pm', '12:00 am', '12:30 am']);
  assert.deepEqual(suggestTimes('7:3'), ['7:30 pm', '7:35 pm', '7:30 am', '7:35 am']);
  assert.deepEqual(suggestTimes('730'), ['7:30 pm', '7:30 am']);
  assert.deepEqual(suggestTimes('7p'), ['7:00 pm', '7:15 pm', '7:30 pm', '7:45 pm']);
  assert.deepEqual(suggestTimes('19'), ['7:00 pm', '7:15 pm', '7:30 pm', '7:45 pm']);
  assert.deepEqual(suggestTimes('07:30'), ['7:30 am']);
  assert.deepEqual(suggestTimes('noo'), ['12:00 pm']);
});

test('nothing typed: usual hours, or the ones after the plan before', () => {
  assert.deepEqual(suggestTimes(''), ['9:00 am', '12:00 pm', '3:00 pm', '7:00 pm']);
  assert.deepEqual(suggestTimes('', readTime('1:30 pm')), ['2:00 pm', '3:00 pm', '4:00 pm', '5:00 pm']);
  assert.deepEqual(suggestTimes('', readTime('10 pm')), ['11:00 pm']);
});

test('no suggestions once the time is finished, or for other words', () => {
  for (const s of ['7:00 pm', '12:00 pm', 'morning', 'after lunch', '25', '7:75', '13pm', '0am', '7 to 9']) assert.deepEqual(suggestTimes(s), [], s);
});

test('finished times are read, and every time says itself back', () => {
  assert.equal(readTime('12am'), 0); assert.equal(readTime('noon'), 720); assert.equal(readTime('19:30'), 1170);
  assert.equal(readTime('7'), null); assert.equal(readTime('lunch'), null);
  for (let t = 0; t < 1440; t += 5) assert.equal(readTime(sayTime(t)), t);
});

test('a task gets a time only where one is being typed, and quick add understands it', () => {
  assert.deepEqual(finishTime('Dinner at 7')[0], { label: '7:00 pm', text: 'Dinner at 7:00 pm' });
  assert.equal(finishTime('Lunch Friday 1')[0].text, 'Lunch Friday 1:00 pm');
  for (const s of ['Buy 7', 'Room 12', 'Dinner at 7:00 pm', 'Dinner at 5:30', 'Meet at', 'Call mom', '7', '']) assert.deepEqual(finishTime(s), [], s);
  const now = new Date(2026, 11, 23, 9, 0);
  for (const { text } of finishTime('Dinner tomorrow at 7')) {
    const p = parseTask(text, now);
    assert.equal(p.title, 'Dinner'); assert.equal(new Date(p.due!).getDate(), 24);
  }
});
