import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepsFor } from '../src/components/tour.ts';
import { TEMPLATES } from '../src/lib/noteForm.ts';

test('every tab’s walkthrough introduces Docs once', () => {
  for (const tab of ['tasks', 'calc', 'notes'] as const) {
    assert.equal(stepsFor(tab).filter((s) => s.target === 'tabs.docs').length, 1, tab);
  }
  assert.ok(!stepsFor('docs').some((s) => s.target === 'tabs.docs'));
});

test('the Docs walkthrough suggests every template by its name', () => {
  const said = stepsFor('docs').map((s) => s.body).join(' ').toLowerCase();
  for (const t of Object.values(TEMPLATES)) assert.ok(said.includes(t.name.toLowerCase()), t.name);
});
