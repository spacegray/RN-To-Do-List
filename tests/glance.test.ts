import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dock, glance, landing } from '../src/lib/glance.ts';

const now = new Date(2026, 11, 27, 12).getTime();
const H = 3600000;
const t = (id: string, due: number | null, done = false, listId = 'a') => ({ id, listId, title: id, done, due, completedAt: done ? now - H : null });
const screen = { w: 400, top: 50, bottom: 750 };

test('a glance counts what is late, left today and done today, and finds what is next', () => {
  const tasks = [t('later', now + 3 * H), t('late', now - H), t('next', now + H), t('tomorrow', now + 24 * H), t('someday', null), t('done', now, true), t('saved away', now + 60000, false, 'old')];
  const g = glance(tasks, new Set(['a']), now);
  assert.deepEqual([g.late, g.left, g.done, g.next?.id], [1, 2, 1, 'next']);
  assert.deepEqual(glance([], new Set(), now), { late: 0, left: 0, done: 0, next: null });
});

test('the widget sticks to its side and never leaves the screen', () => {
  assert.deepEqual(dock('right', 1, { w: 28, h: 76 }, screen), { x: 372, y: 674 });
  assert.deepEqual(dock('left', 0, { w: 260, h: 330 }, screen, 8), { x: 8, y: 50 });
  assert.equal(dock('left', 0.5, { w: 260, h: 900 }, screen).y, 50); // taller than the screen: starts at the top
  assert.equal(dock('left', 7, { w: 28, h: 76 }, screen).y, 674);
});

test('letting go picks the nearer side, or the one it was thrown at', () => {
  const box = { w: 28, h: 100 };
  assert.deepEqual(landing(100, 350, 0, box, screen), { side: 'left', at: 0.5 });
  assert.equal(landing(300, 350, 0, box, screen).side, 'right');
  assert.equal(landing(300, 350, -900, box, screen).side, 'left');
  assert.equal(landing(100, 9999, 900, box, screen).at, 1);
});
