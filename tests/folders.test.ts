import assert from 'node:assert/strict';
import { test } from 'node:test';
import { folderCounts, folderName, FOLDERS, readFolder } from '../src/lib/folders.ts';
import { KINDS, TEMPLATES } from '../src/lib/noteForm.ts';

test('folders: names, counts and what is accepted', () => {
  assert.deepEqual([folderName('finance'), folderName(null), folderName('recipes')], ['Finance', '', 'recipes']);
  assert.deepEqual(folderCounts([{ folder: 'travel' }, { folder: null }, {}, { folder: 'travel' }, { folder: 'finance' }]), { travel: 2, finance: 1 });
  assert.deepEqual([readFolder('travel'), readFolder(' '), readFolder(3), readFolder('x'.repeat(41))], ['travel', null, null, null]);
});

test('every template starts in a folder that exists', () => {
  assert.deepEqual(KINDS.map((k) => TEMPLATES[k].folder), ['travel', 'finance', 'finance', 'finance', 'travel']);
  for (const k of KINDS) assert.ok(FOLDERS.some(([id]) => id === TEMPLATES[k].folder));
});
