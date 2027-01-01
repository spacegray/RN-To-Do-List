import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addIdea, choices, nearWhat, SAMPLES } from '../src/lib/ideas.ts';
import { newForm, PLAN, setAbout, setCell, setStays } from '../src/lib/noteForm.ts';
import { parseStay } from '../src/lib/stays.ts';

test('Plan for me asks for what is missing, offers three at 4 stars or more, and fills in the pick', () => {
  let f = newForm('itinerary').form;
  assert.deepEqual(nearWhat(f), { city: '', stay: '' });
  f = setStays(setAbout(f, 0, 'Avalon'), [parseStay('Pavilion Hotel, 513 Crescent Ave')!]);
  assert.deepEqual(nearWhat(f), { city: 'Avalon', stay: '513 Crescent Ave' });
  const all = [{ ...SAMPLES[0], name: 'Poor one', rating: 3.9 }, ...SAMPLES];
  const three = choices(all, f, 0);
  assert.equal(three.length, 3);
  assert.ok(three.every((i) => i.rating >= 4));
  assert.notDeepEqual(choices(all, f, 3), three);
  const picked = addIdea(f, 0, three[0]);
  assert.equal(picked.g[0].length, 1, 'uses the blank line');
  assert.equal(picked.g[0][0][PLAN.plan], three[0].name);
  assert.ok(!choices(all, picked, 0).some((i) => i.name === three[0].name), 'not offered twice');
  const kept = addIdea(setCell(f, 0, 0, PLAN.plan, 'Mine'), 0, three[1]);
  assert.deepEqual(kept.g[0].map((r) => r[PLAN.plan]), ['Mine', three[1].name]);
});
