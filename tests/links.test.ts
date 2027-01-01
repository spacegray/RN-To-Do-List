import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanLink, linkParts, linksIn, siteName } from '../src/lib/links.ts';

test('links are found in a sentence, without the punctuation around them', () => {
  assert.deepEqual(linkParts('See https://example.com/a?b=1, then (www.test.org/x).'), [
    { text: 'See ' }, { text: 'https://example.com/a?b=1', url: 'https://example.com/a?b=1' }, { text: ', then (' },
    { text: 'www.test.org/x', url: 'https://www.test.org/x' }, { text: ').' },
  ]);
  assert.deepEqual(linksIn('https://en.wikipedia.org/wiki/Bed_(furniture)'), ['https://en.wikipedia.org/wiki/Bed_(furniture)']);
});

test('only web addresses count', () => {
  for (const t of ['Buy milk', 'javascript:alert(1)', 'mail tom@www.example.com', 'http://', 'file:///etc/hosts', 'e.g. this']) assert.deepEqual(linksIn(t), [], t);
});

test('the same link is listed once, and a button shows the site', () => {
  assert.deepEqual(linksIn('https://a.com https://a.com'), ['https://a.com/']);
  assert.equal(siteName('https://www.example.com/long/path'), 'example.com');
});

test('ad and tracking codes are taken off a pasted link, and the rest stays', () => {
  assert.equal(cleanLink('https://a.com/show/?_gl=1*ahu583*_gcl_au*MTMy'), 'https://a.com/show/');
  assert.equal(cleanLink('https://a.com/s?q=boat&utm_source=x&gclid=1&day=2#map'), 'https://a.com/s?q=boat&day=2#map');
  assert.equal(cleanLink('https://a.com/s?q=boat'), 'https://a.com/s?q=boat');
});
