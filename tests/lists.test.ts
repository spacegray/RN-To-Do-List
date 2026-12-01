import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  activeLists, canAddActive, cleanListName, drawers, foldStarter, homeFor, homeStrays, listCounts, MAX_ACTIVE, nextPosition,
  savedLists, type TaskList,
} from '../src/lib/lists.ts';

const list = (id: string, extra: Partial<TaskList> = {}): TaskList => ({
  id, name: `List ${id}`, color: 'violet', emoji: null, kind: 'personal', position: 0, sortMode: 'smart', archivedAt: null, createdAt: 1000, changedAt: 1000, ...extra,
});

test('active lists sort by position; saved lists newest-saved first', () => {
  const ls = [list('b', { position: 2 }), list('a', { position: 1 }), list('s1', { archivedAt: 10 }), list('s2', { archivedAt: 20 })];
  assert.deepEqual(activeLists(ls).map((l) => l.id), ['a', 'b']);
  assert.deepEqual(savedLists(ls).map((l) => l.id), ['s2', 's1']);
  assert.equal(nextPosition(ls), 3);
});

test('no list limit for now', () => {
  assert.equal(MAX_ACTIVE, null);
  assert.equal(canAddActive(Array.from({ length: 50 }, (_, i) => list(String(i)))), true);
});

test("when a limit is set, saved lists don't count towards it", () => {
  const five = Array.from({ length: 5 }, (_, i) => list(String(i)));
  assert.equal(canAddActive(five, 5), false);
  assert.equal(canAddActive([...five.slice(1), list('x', { archivedAt: 5 })], 5), true);
});

test('list names are tidied and never repeat exactly', () => {
  const ls = [list('a', { name: 'Groceries' }), list('b', { name: 'Groceries 2' })];
  assert.equal(cleanListName('  groceries ', ls), 'groceries 3');
  assert.equal(cleanListName('Groceries', ls, 'a'), 'Groceries', 'renaming a list to its own name is fine');
  assert.equal(cleanListName('   ', []), 'Untitled list');
  assert.equal(cleanListName('x'.repeat(150), []).length, 100);
});

test('tasks without a real list move to the first active list, without a new change stamp', () => {
  const ls = [list('saved', { archivedAt: 5 }), list('home', { position: 1 }), list('other', { position: 2 })];
  const tasks = [{ id: 't1', listId: '', changedAt: 7 }, { id: 't2', listId: 'other', changedAt: 8 }, { id: 't3', listId: 'gone', changedAt: 9 }];
  const out = homeStrays(tasks, ls);
  assert.deepEqual(out.map((t) => t.listId), ['home', 'other', 'home']);
  assert.equal(out[0].changedAt, 7);
  assert.equal(homeStrays(out, ls), out, 'nothing to fix hands back the same array');
  assert.equal(homeFor('other', ls), 'other');
});

test("a device's untouched starter list folds into the account's first list", () => {
  const starter = list('mine', { starter: true });
  const account = list('acct', { name: 'Tasks', position: 0 });
  const tasks = [{ id: 't', listId: 'mine' }];
  const fold = foldStarter([starter, account], tasks, { acct: 1000 });
  assert.ok(fold);
  assert.deepEqual(fold.lists.map((l) => l.id), ['acct']);
  assert.equal(fold.tasks[0].listId, 'acct');
  assert.equal(fold.from, 'mine');
  assert.equal(fold.to, 'acct');
});

test('the starter stays when it was renamed, already sent, or the account has no lists', () => {
  const tasks = [{ id: 't', listId: 'mine' }];
  const account = list('acct');
  assert.equal(foldStarter([list('mine', { starter: true, changedAt: 2000 }), account], tasks, { acct: 1 }), null, 'renamed');
  assert.equal(foldStarter([list('mine', { starter: true }), account], tasks, { acct: 1, mine: 1000 }), null, 'already sent');
  assert.equal(foldStarter([list('mine', { starter: true })], tasks, {}), null, 'nothing on the account');
});

test('counts and cabinet drawers', () => {
  const counts = listCounts([{ listId: 'a', done: true }, { listId: 'a', done: false }, { listId: 'b', done: false }]);
  assert.deepEqual(counts, { a: { done: 1, total: 2 }, b: { done: 0, total: 1 } });
  const d = drawers([list('w', { kind: 'work' }), list('p'), list('s', { archivedAt: 3, kind: 'work' })]);
  assert.deepEqual(d.map((x) => [x.key, x.lists.map((l) => l.id)]), [['personal', ['p']], ['work', ['w']], ['school', []], ['saved', ['s']]]);
});
