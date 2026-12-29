import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canPopOut, withFullUrls } from '../src/lib/popOut.ts';

test('only plain, unlocked notes pop out', () => {
  assert.equal(canPopOut({}), true);
  assert.equal(canPopOut({ locked: null, form: null }), true);
  assert.equal(canPopOut({ locked: { d: 'x' } }), false);
  assert.equal(canPopOut({ form: { k: 'trip' } }), false);
  assert.equal(canPopOut(undefined), false);
});

test('font addresses are made whole', () => {
  const base = 'https://example.test/app/';
  assert.equal(withFullUrls('src: url("/a/b.ttf")', base), 'src: url("https://example.test/a/b.ttf")');
  assert.equal(withFullUrls("src: url(b.ttf) format('truetype'), url('/c.woff')", base), 'src: url("https://example.test/app/b.ttf") format(\'truetype\'), url("https://example.test/c.woff")');
  assert.equal(withFullUrls('src: url(data:font/woff;base64,AA==)', base), 'src: url("data:font/woff;base64,AA==")');
});
