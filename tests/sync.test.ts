import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  applyPull, classifyFailure, stableUuid, dropUntouchedSamples, isUuid, keepNoteDevice, keepTaskDevice, markSent, noteToRow, planPush,
  retryDelay, rowToNote, rowToTask, taskToRow, withUuids, listToRow, rowToList, keepListDevice, rekeyForNewAccount, rekeyUnsent, foldCarriedLists, isRefusedRow, claimFor, isTakenId, clip, dedupeById, afterRow, type LocalNote, type LocalTask,
} from '../src/lib/sync.ts';
import { newForm } from '../src/lib/noteForm.ts';
import type { TaskList } from '../src/lib/lists.ts';

const task = (id: string, changedAt: number, extra: Partial<LocalTask> = {}): LocalTask => ({
  id, listId: 'list-a', position: 0, title: `Task ${id}`, done: false, due: null, tag: null, priority: 'normal',
  createdAt: 1000, completedAt: null, changedAt, notifId: null, fired: false, ...extra,
});
const keep = (r: LocalTask, l?: LocalTask) => keepTaskDevice(r, l);

test('withUuids replaces old short IDs and keeps UUIDs', () => {
  const u = randomUUID();
  const out = withUuids([{ id: 'abc123' }, { id: u }]);
  assert.ok(isUuid(out[0].id));
  assert.equal(out[1].id, u);
});

test('the upgrade gives the same new ID every time, so two tabs agree', () => {
  assert.equal(stableUuid('mdk1abc'), stableUuid('mdk1abc'));
  assert.notEqual(stableUuid('mdk1abc'), stableUuid('mdk2abc'));
  const ids = new Set(Array.from({ length: 5000 }, (_, i) => stableUuid(`id${i}x`)));
  assert.equal(ids.size, 5000);
  assert.ok(isUuid(stableUuid('anything')));
});

test('planPush sends new and changed items, and deletes for items gone locally', () => {
  const plan = planPush([task('a', 5), task('b', 9), task('c', 3)], { a: 5, b: 4, gone: 2 });
  assert.deepEqual(plan.upserts.map((t) => t.id).sort(), ['b', 'c']);
  assert.deepEqual(plan.deletes, ['gone']);
});

test('markSent records what the server has and forgets deleted IDs', () => {
  assert.deepEqual(markSent({ a: 1, gone: 2 }, [task('a', 7), task('n', 3)], ['gone']), { a: 7, n: 3 });
});

test('applyPull adds new rows and keeps newest-first order by creation', () => {
  const local = [task('old', 10, { createdAt: 100 })];
  const r = applyPull(local, [{ item: task('new', 20, { createdAt: 500 }), deleted: false }], {}, keep);
  assert.deepEqual(r.items.map((t) => t.id), ['new', 'old']);
  assert.equal(r.added.length, 1);
  assert.equal(r.sent.new, 20);
});

test('applyPull: the newer change wins in both directions', () => {
  const local = [task('a', 50, { title: 'mine' }), task('b', 10, { title: 'mine' })];
  const r = applyPull(local, [
    { item: task('a', 40, { title: 'theirs' }), deleted: false },
    { item: task('b', 60, { title: 'theirs' }), deleted: false },
  ], { a: 30, b: 10 }, keep);
  assert.equal(r.items.find((t) => t.id === 'a')!.title, 'mine');
  assert.equal(r.items.find((t) => t.id === 'b')!.title, 'theirs');
  assert.equal(r.sent.a, 30, 'the newer local copy still needs sending');
  assert.equal(planPush(r.items, r.sent).upserts.map((t) => t.id).join(), 'a');
});

test('applyPull hands back the same list when nothing is new, so re-pulled rows do not trigger another sync', () => {
  const local = [task('a', 50), task('b', 60)];
  const r = applyPull(local, [{ item: task('a', 50), deleted: false }, { item: task('b', 40), deleted: false }], {}, keep);
  assert.equal(r.items, local);
});

test('applyPull: a tie confirms the local copy is on the server', () => {
  const r = applyPull([task('a', 50)], [{ item: task('a', 50), deleted: false }], {}, keep);
  assert.equal(r.sent.a, 50);
  assert.equal(r.changed.length, 0);
});

test('applyPull: deletes remove older local copies but not newer ones', () => {
  const local = [task('a', 10), task('b', 90)];
  const r = applyPull(local, [
    { item: task('a', 20), deleted: true },
    { item: task('b', 20), deleted: true },
  ], { a: 10, b: 10 }, keep);
  assert.deepEqual(r.items.map((t) => t.id), ['b']);
  assert.deepEqual(r.removed, ['a']);
  assert.equal('a' in r.sent, false);
});

test('undoing a delete after it was sent brings the task back with a newer stamp', () => {
  let sent = markSent({}, [task('a', 10)], []);
  sent = markSent(sent, [], planPush([], sent).deletes); // deleted and sent
  const restored = task('a', 30);
  assert.deepEqual(planPush([restored], sent).upserts.map((t) => t.id), ['a']);
});

test('untouched starter items are dropped only when the account already has things', () => {
  const items = [task('s', 1000, { sample: true }), task('e', 2000, { sample: true }), task('m', 1000)];
  assert.deepEqual(dropUntouchedSamples(items, true).map((t) => t.id), ['e', 'm']);
  assert.equal(dropUntouchedSamples(items, false).length, 3);
});

test('task rows round-trip', () => {
  const t = task(randomUUID(), Date.UTC(2026, 10, 27, 9), { due: Date.UTC(2026, 10, 28, 14), tag: 'work', priority: 'high' });
  const row = taskToRow(t, 'user');
  assert.equal(row.list_id, 'list-a', 'a task goes up with its own list');
  assert.equal(rowToTask({ ...row, position: 512 }).item.position, 512);
  assert.equal(row.due_at, '2026-11-28T14:00:00.000Z');
  const back = rowToTask(row, Date.UTC(2026, 10, 27)).item;
  assert.equal(back.due, t.due);
  assert.equal(back.listId, 'list-a');
  assert.equal(back.changedAt, t.changedAt);
  assert.equal(back.fired, false, 'a future due time still rings');
  assert.equal(rowToTask({ ...row, due_at: '2020-01-01T00:00:00Z' }).item.fired, true, 'a past due time does not');
  assert.equal(rowToTask({ ...row, deleted_at: '2026-11-27T10:00:00Z' }).deleted, true);
});

test('a task with no list yet falls back to the given list', () => {
  assert.equal(taskToRow(task('x', 1, { listId: '' }), 'u', 'fallback').list_id, 'fallback');
});

test('list rows round-trip, and unknown colours or kinds fall back safely', () => {
  const l: TaskList = { id: randomUUID(), name: 'Bio 201', color: 'coral', emoji: null, kind: 'school', position: 2, sortMode: 'manual', archivedAt: Date.UTC(2026, 10, 30), createdAt: 1000, changedAt: 2000 };
  const row = listToRow(l, 'user');
  assert.equal(row.archived_at, '2026-11-30T00:00:00.000Z');
  assert.deepEqual(rowToList(row).item, l);
  const odd = rowToList({ ...row, color: 'neon', kind: 'hobby', sort_mode: 'random' }).item;
  assert.equal(odd.sortMode, 'smart');
  assert.equal(odd.color, 'violet');
  assert.equal(odd.kind, 'personal');
  assert.equal(listToRow({ ...l, name: '' }, 'u').name, 'Untitled list');
});

test('a list pulled from the account keeps knowing it was this device\'s starter', () => {
  const l: TaskList = { id: 'a', name: 'Tasks', color: 'violet', emoji: null, kind: 'personal', position: 0, sortMode: 'smart', archivedAt: null, createdAt: 1, changedAt: 5 };
  assert.equal(keepListDevice(l, { ...l, starter: true }).starter, true);
  assert.equal(keepListDevice(l, undefined).starter, undefined);
});

test('task rows never carry an empty or overlong title', () => {
  assert.equal(taskToRow(task('x', 1, { title: '' }), 'u', 'l').title, 'Untitled');
  assert.equal(taskToRow(task('x', 1, { title: 'a'.repeat(600) }), 'u', 'l').title.length, 500);
});

const note = (extra: Partial<LocalNote> = {}): LocalNote => ({
  id: randomUUID(), title: 'Note', body: 'Body', calc: [{ expr: '2 + 2', result: '4' }], reminder: null, pinned: false,
  createdAt: 1000, updatedAt: 2000, changedAt: 2000, notifId: null, fired: false, ...extra,
});

test('note rows round-trip, calc tape included', () => {
  const n = note({ reminder: Date.UTC(2030, 0, 1) });
  const back = rowToNote(noteToRow(n, 'user')).item;
  assert.deepEqual(back.calc, n.calc);
  assert.equal(back.reminder, n.reminder);
  assert.equal(back.changedAt, n.changedAt);
});

test('device details survive a newer copy, unless the reminder time changed', () => {
  const local = note({ notifId: 'n1', reminder: 5000 });
  assert.equal(keepNoteDevice({ ...local, changedAt: 9000 }, local).notifId, 'n1');
  assert.equal(keepNoteDevice({ ...local, reminder: 7000, changedAt: 9000 }, local).notifId, null);
  const t = task('a', 1, { due: 5000, notifId: 'x', fired: true });
  assert.equal(keepTaskDevice({ ...t, notifId: null, fired: false, changedAt: 2 }, t).notifId, 'x');
});

test('pinning on another device does not move a note up the "last edited" order', () => {
  const local = note({ updatedAt: 2000 });
  assert.equal(keepNoteDevice({ ...local, pinned: true, updatedAt: 9000, changedAt: 9000 }, local).updatedAt, 2000);
  assert.equal(keepNoteDevice({ ...local, body: 'edited', updatedAt: 9000, changedAt: 9000 }, local).updatedAt, 9000);
});

test('failures: network problems count as offline, the rest as errors; retries slow down', () => {
  assert.equal(classifyFailure(new TypeError('Failed to fetch')), 'offline');
  assert.equal(classifyFailure({ message: 'permission denied', status: 403 }), 'error');
  assert.deepEqual([1, 2, 3, 4, 9].map(retryDelay), [5000, 15000, 60000, 300000, 300000]);
});

test('"Add them to my account" copies everything with new IDs and keeps tasks on their lists', () => {
  let n = 0;
  const id = () => `new-${++n}`;
  const lists = [{ id: 'L1', starter: true, changedAt: 1 }, { id: 'L2', changedAt: 1 }];
  const tasks = [{ id: 'T1', listId: 'L2', changedAt: 1 }, { id: 'T2', listId: 'L1', changedAt: 1 }];
  const notes = [{ id: 'N1', changedAt: 1 }];
  const r = rekeyForNewAccount(lists, tasks, notes, id, 500);
  const ids = [...r.lists, ...r.tasks, ...r.notes].map((x) => x.id);
  assert.ok(ids.every((x) => x.startsWith('new-')), 'no old IDs left');
  assert.equal(new Set(ids).size, ids.length, 'all different');
  assert.equal(r.tasks[0].listId, r.lists[1].id);
  assert.equal(r.tasks[1].listId, r.lists[0].id);
  assert.equal(r.lists[0].starter, undefined, 'a copied list is never folded away');
  assert.ok([...r.lists, ...r.tasks, ...r.notes].every((x) => x.changedAt === 500));
});

test('a task deleted here but not sent yet is not pulled back from the server', () => {
  const sent = { a: 10 };
  const r = applyPull([], [{ item: task('a', 10), deleted: false }], sent, keep);
  assert.equal(r.items.length, 0);
  const edited = applyPull([], [{ item: task('a', 20), deleted: false }], sent, keep);
  assert.equal(edited.items.length, 1, 'an edit made elsewhere after the last send still comes back');
});

test('dedupeById keeps one copy, the newest', () => {
  const out = dedupeById([task('a', 1), task('b', 1), task('a', 5)]);
  assert.deepEqual(out.map((t) => [t.id, t.changedAt]), [['b', 1], ['a', 5]]);
  const same = [task('a', 1)];
  assert.equal(dedupeById(same), same);
});

test('the next page starts strictly after the last row by time, then id', () => {
  assert.equal(afterRow('2026-12-01T10:47:15.076151+00:00', 'abc'),
    'server_updated_at.gt."2026-12-01T10:47:15.076151+00:00",and(server_updated_at.eq."2026-12-01T10:47:15.076151+00:00",id.gt.abc)');
});

test('first sync with an account: items it lacks get new IDs, items it has keep theirs', () => {
  let n = 0; const id = () => `new-${++n}`;
  const lists = [{ id: 'L-other' }, { id: 'L-mine' }];
  const tasks = [{ id: 'T-other', listId: 'L-other' }, { id: 'T-mine', listId: 'L-mine' }, { id: 'T-new', listId: 'L-mine' }];
  const notes = [{ id: 'N-other' }, { id: 'N-mine' }];
  const sent = { lists: { 'L-mine': 1 }, tasks: { 'T-mine': 1 }, notes: { 'N-mine': 1 } };
  const r = rekeyUnsent(lists, tasks, notes, sent, id);
  assert.deepEqual(r.lists.map((l) => l.id), ['new-1', 'L-mine']);
  assert.deepEqual(r.notes.map((x) => x.id), ['new-2', 'N-mine']);
  assert.deepEqual(r.tasks.map((t) => [t.id, t.listId]), [['new-3', 'new-1'], ['T-mine', 'L-mine'], ['new-4', 'L-mine']]);
  assert.equal(r.tasks[1], tasks[1]); // untouched objects stay the same
  assert.equal(r.listIds.get('L-other'), 'new-1');
});

test('clip shortens without leaving half an emoji', () => {
  assert.equal(clip('abc', 5), 'abc');
  assert.equal(clip('a'.repeat(499) + '😀', 500), 'a'.repeat(499));
  assert.equal(clip('ab😀', 4), 'ab😀');
  assert.equal(clip('ab😀cd', 3), 'ab');
});

test('a carried-over list with only samples merges into the account list of the same name; real content stays', () => {
  const lists = [{ id: 'acct', name: 'Tasks' }, { id: 'carried', name: 'tasks ' }, { id: 'mine', name: 'Trip' }, { id: 'acct2', name: 'Trip' }];
  const tasks = [{ id: 's1', listId: 'carried', sample: true }, { id: 'real', listId: 'mine', sample: false }];
  const r = foldCarriedLists(lists, tasks, ['carried', 'mine'], { acct: 1, acct2: 1 }, (t) => t.sample);
  assert.deepEqual(r.lists.map((l) => l.id), ['acct', 'mine', 'acct2']);
  assert.deepEqual(r.tasks.map((t) => t.listId), ['acct', 'mine']);
  assert.equal(r.moved.get('carried'), 'acct');
});

test('a refused row is told apart from a missing sign-in, which has the same code', () => {
  assert.equal(isRefusedRow({ code: '42501', message: 'new row violates row-level security policy (USING expression) for table "tasks"' }), true);
  assert.equal(isRefusedRow({ code: '42501', message: 'permission denied for table tasks' }), false);
  assert.equal(isRefusedRow(new TypeError('Failed to fetch')), false);
  assert.equal(isRefusedRow(null), false);
});

test('claimFor decides what happens to the device when someone signs in', () => {
  const d = { owner: null, savedOwner: null, unsent: 0, written: 0 };
  assert.equal(claimFor('me', d), 'take');
  assert.equal(claimFor('me', { ...d, owner: 'me', savedOwner: 'me', unsent: 3 }), 'mine');
  // another tab got there first: never clear or ask on top of it
  assert.equal(claimFor('me', { ...d, owner: 'them', savedOwner: 'me', unsent: 3 }), 'joined');
  assert.equal(claimFor('me', { ...d, savedOwner: 'me', written: 3 }), 'joined');
  // someone else's things are never offered, only cleared, and not silently if they'd be lost
  assert.equal(claimFor('me', { ...d, owner: 'them', savedOwner: 'them', written: 9 }), 'clear');
  assert.equal(claimFor('me', { ...d, owner: 'them', savedOwner: 'them', unsent: 1, written: 9 }), 'unsaved');
  assert.equal(claimFor('me', { ...d, written: 2 }), 'offer');
});

test('isTakenId knows an ID that belongs to another account from other failures', () => {
  assert.equal(isTakenId({ code: '23505' }), true);
  assert.equal(isTakenId({ code: '42501', message: 'new row violates row-level security policy' }), false);
  assert.equal(isTakenId(null), false);
});

test('a note keeps its folder on the way up and down', () => {
  const row = noteToRow(note({ folder: 'travel' }), 'user');
  assert.equal(row.folder, 'travel');
  assert.equal(rowToNote(row).item.folder, 'travel');
  assert.equal(rowToNote({ ...row, folder: 'recipes' }).item.folder, 'recipes', 'one from a newer version stays');
  assert.equal(rowToNote({ ...row, folder: undefined }).item.folder, null);
  assert.equal(noteToRow(note({ folder: 'x'.repeat(41) }), 'user').folder, null, 'the database would refuse it');
});

test('a template goes up and comes back with its boxes, and an outdated one is left behind', () => {
  const made = newForm('trip');
  const n = note({ ...made });
  const row = noteToRow(n, 'user');
  assert.deepEqual(rowToNote(JSON.parse(JSON.stringify(row))).item.form, made.form);
  assert.equal(rowToNote({ ...row, body: 'edited by an older version' }).item.form, null);
  assert.equal(noteToRow({ ...n, body: 'changed' }, 'user').form, null);
  assert.equal(noteToRow(note({}), 'user').form, null);
});
