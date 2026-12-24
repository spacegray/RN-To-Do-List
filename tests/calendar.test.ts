import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, byDay, dayKey, dueOnDay, monthGrid, readDay, startOfWeek, weekDays } from '../src/lib/calendar.ts';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m, d, h, min).getTime();

test('weeks start on Monday', () => {
  assert.equal(dayKey(startOfWeek(at(2026, 11, 3, 15))), '2026-11-30', 'Thu Dec 3 is in the week of Mon Nov 30');
  assert.equal(dayKey(startOfWeek(at(2026, 11, 6))), '2026-11-30', 'Sunday belongs to the week before');
  assert.deepEqual(weekDays(at(2026, 11, 1)).map(dayKey), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
});

test('a month grid covers whole weeks and marks the days outside the month', () => {
  const g = monthGrid(at(2026, 11, 15)); // December 2026 starts on a Tuesday
  assert.equal(g.length, 5);
  assert.equal(dayKey(g[0][0].day), '2026-11-30');
  assert.equal(g[0][0].inMonth, false);
  assert.equal(dayKey(g[0][1].day), '2026-12-01');
  assert.equal(g.flat().filter((d) => d.inMonth).length, 31);
  assert.equal(dayKey(addMonths(at(2026, 11, 31), 1)), '2027-01-01');
});

test('tasks group by due day, sorted by time; undated tasks are left out', () => {
  const m = byDay([{ due: at(2026, 11, 3, 17) }, { due: null }, { due: at(2026, 11, 3, 9) }, { due: at(2026, 11, 4) }]);
  assert.deepEqual([...m.keys()], ['2026-12-03', '2026-12-04']);
  assert.equal(new Date(m.get('2026-12-03')![0].due!).getHours(), 9);
});

test('adding on a calendar day keeps a typed time, otherwise 9 am', () => {
  const day = at(2026, 11, 3);
  assert.equal(dueOnDay(day, at(2026, 10, 30, 17, 30), true), at(2026, 11, 3, 17, 30));
  assert.equal(dueOnDay(day, null, false), at(2026, 11, 3, 9));
});

test('a task dropped on another day keeps its time', () => {
  assert.equal(dueOnDay(at(2027, 0, 2), at(2026, 11, 24, 19, 30), true), at(2027, 0, 2, 19, 30));
  assert.equal(dueOnDay(at(2026, 2, 8), at(2026, 2, 7, 9), true), at(2026, 2, 8, 9), 'also when the clocks change');
});

test('a date field is read once it is a whole date', () => {
  assert.equal(readDay('2026-12-24'), at(2026, 11, 24));
  for (const half of ['', '0002-12-24', '2026-02-31', '12/24/2026']) assert.equal(readDay(half), null, half);
});
