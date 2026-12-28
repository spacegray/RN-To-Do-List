import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stagePosts, postId } from '../src/lib/socialPosts.ts';
import { folderName, folderCounts, SOCIAL } from '../src/lib/folders.ts';
import { noteToRow, rowToNote, isUuid } from '../src/lib/sync.ts';

const a = { id: 'one', title: '  Launch video  ', done: false, due: 123 };
const b = { id: 'two', title: 'Launch video', done: true, due: null };

test('staging opens an editable draft and leaves the task and its reminder alone', () => {
  const { notes: [draft], editingId } = stagePosts([], [Object.freeze(a)], 100);
  assert.ok(isUuid(draft.id));
  assert.equal(editingId, postId(a.id));
  assert.equal(draft.title, 'Launch video');
  assert.equal(draft.body, '');
  assert.equal(draft.reminder, null);
  assert.equal(draft.folder, SOCIAL);
  assert.equal(folderName(draft.folder), 'Social post staging');
  const restored = rowToNote(noteToRow(draft, 'user')).item;
  assert.equal(restored.id, postId(a.id));
  assert.equal(restored.folder, SOCIAL);
});

test('multiselect stages each ID once, including same-title tasks', () => {
  const r = stagePosts([], [a, a, b], 1);
  assert.equal(r.editingId, null);
  assert.equal(r.notes.length, 2);
  assert.deepEqual(folderCounts(r.notes), { social: 2 });
  assert.equal(stagePosts(r.notes, [a, b], 2).notes.length, 2);
});

test('a renamed task reopens the edited caption, preserving title and attachments', () => {
  const n = stagePosts([], [a], 1).notes[0];
  const edited = { ...n, title: 'Reel', body: 'Edited caption', pinned: true, photos: [] };
  const result = stagePosts([edited], [{ ...a, title: 'Changed' }], 34);
  assert.equal(result.editingId, n.id);
  assert.deepEqual(result.notes, [edited]);
  const moved = { ...edited, folder: 'personal' };
  assert.deepEqual(stagePosts([moved], [a], 35).notes, [{ ...edited, changedAt: 35 }]);
});

test('blank items never open missing notes', () => {
  const blank = { id: '0', title: ' ' };
  assert.deepEqual(stagePosts([], [blank], 2), { notes: [], editingId: null });
  assert.equal(stagePosts([], [blank, b], 3).editingId, postId(b.id));
});
