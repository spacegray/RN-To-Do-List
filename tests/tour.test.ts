import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { placeOf, tourSteps } from '../src/components/tour.ts';
import { TEMPLATES } from '../src/lib/noteForm.ts';

const all = Object.entries(tourSteps);

test('each page has its own walkthrough', () => {
  const at = { home: false, calendar: null, tab: 'tasks' as const };
  assert.deepEqual([placeOf({ ...at, home: true }), placeOf(at), placeOf({ ...at, calendar: 'month' }), placeOf({ ...at, tab: 'docs' })], ['home', 'tasks', 'calendar', 'docs']);
});

test('steps are short, and none is repeated on a page', () => {
  for (const [place, steps] of all) {
    for (const s of steps) assert.ok(s.title.length <= 24 && s.body.length <= 110, `${place}: ${s.title}`);
    assert.equal(new Set(steps.map((s) => s.target)).size, steps.length, place);
  }
});

test('every step points at something in the app', () => {
  const read = (d: string) => readdirSync(d).filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(`${d}/${f}`, 'utf8')).join('\n');
  const code = read('src/components') + read('src/screens');
  for (const [place, steps] of all) for (const { target } of steps) {
    const [head, tail] = target.split('.');
    const said = code.includes(`'${target}'`) || code.includes(`"${target}"`) || (['notes', 'docs'].includes(head) && code.includes(`\`\${at}.${tail}\``)) || head === 'tabs';
    assert.ok(said, `${place}: ${target}`);
  }
});

test('the other tabs introduce Docs once, and both Docs walkthroughs name every template', () => {
  for (const tab of ['tasks', 'calc', 'notes'] as const) assert.equal(tourSteps[tab].filter((s) => s.target === 'tabs.docs').length, 1, tab);
  const said = (keys: string[]) => tourSteps.docs.filter((s) => keys.includes(s.target)).map((s) => s.body).join(' ').toLowerCase();
  for (const t of Object.values(TEMPLATES)) for (const k of [['docs.trip', 'docs.money'], ['docs.new']]) assert.ok(said(k).includes(t.name.toLowerCase()), `${t.name} in ${k}`);
});
