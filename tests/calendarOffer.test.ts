import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOffered } from '../src/lib/calendarOffer.ts';

const box = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
};

test('on is everyone, and anything unset is nobody, link or not', () => {
  assert.equal(isOffered('on', '', box()), true);
  assert.equal(isOffered('pending', '', box()), true);
  assert.equal(isOffered(undefined, '?calendar=review', box()), false);
  assert.equal(isOffered('', '?calendar=review', box()), false);
});

test('in review, only a browser that opened the link sees it, and it stays until turned off', () => {
  const mine = box();
  assert.equal(isOffered('review', '', mine), false);
  assert.equal(isOffered('review', '?calendar=yes', mine), false);
  assert.equal(isOffered('review', '?calendar=review', mine), true);
  assert.equal(isOffered('review', '', mine), true);
  assert.equal(isOffered('review', '', box()), false);
  assert.equal(isOffered('review', '?calendar=off', mine), false);
  assert.equal(isOffered('review', '', mine), false);
});

test('blocked storage still works for the page that has the link', () => {
  const no = () => { throw new Error('blocked'); };
  const shut = { getItem: no, setItem: no, removeItem: no };
  assert.equal(isOffered('review', '?calendar=review', shut), true);
  assert.equal(isOffered('review', '', shut), false);
  assert.equal(isOffered('review', '?calendar=review', null), true);
});
