import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, startOfDay } from '../src/lib/calendar.ts';
import { daysBetween, firstDay, guessMinutes, plannedDue, planDays, sayMinutes, stepMinutes, type PlanDay } from '../src/lib/planner.ts';

const at = (d: number, h = 0) => new Date(2026, 11, d, h).getTime();
const week = (busy: number[] = [], n = 7): PlanDay[] => Array.from({ length: n }, (_, i) => ({ day: addDays(at(21), i), busy: busy[i] ?? 0, open: true }));
const tasks = (...m: number[]) => m.map((minutes, i) => ({ id: `t${i}`, minutes }));
const date = (ms: number) => new Date(ms).getDate();

test('time guesses use what the task says, then its words', () => {
  const cases: [string, number][] = [
    ['Read for 20 min', 20], ['Practice 1.5 hours', 90], ['Walk half an hour', 30], ['Edit video 1 hour 15 min', 75], ['Nap for an hour', 60],
    ['Book the dentist', 15], ['Dentist', 60], ['Deep clean the living room', 90], ['Shop for groceries', 60], ['Send the invites', 15],
    ['Set the table', 30], ['Learn chapter 5', 30], ['Drive 900 hours', 480], ['', 30],
  ];
  for (const [title, m] of cases) assert.equal(guessMinutes(title), m, title);
});

test('time steps and labels', () => {
  assert.equal(stepMinutes(30, 1), 45);
  assert.equal(stepMinutes(20, -1), 15, 'from between two steps');
  assert.equal(stepMinutes(5, -1), 5);
  assert.equal(stepMinutes(480, 1), 480);
  assert.deepEqual([45, 60, 90].map(sayMinutes), ['45 min', '1 hr', '1 hr 30']);
});

test('planning starts tomorrow in the evening, and nothing is due in the past', () => {
  assert.equal(date(firstDay(at(23, 11))), 23);
  assert.equal(date(firstDay(at(23, 19))), 24);
  assert.equal(new Date(plannedDue(at(24), at(23, 11))).getHours(), 9);
  assert.equal(new Date(plannedDue(at(23), at(23, 11))).getHours(), 20);
  assert.ok(plannedDue(at(23), at(23, 21)) > at(23, 21));
  assert.equal(daysBetween(at(30), addDays(at(30), 3)).length, 4);
});

test('tasks spread out in order, around busy days', () => {
  const p = planDays(tasks(30, 30, 30), week([0, 60]), 60);
  assert.deepEqual(p.over, []);
  assert.deepEqual([p.at.t0, p.at.t1, p.at.t2].map(date), [21, 23, 24]);
});

test('a task longer than the limit gets an empty day to itself', () => {
  const p = planDays(tasks(15, 180, 15), week([], 3), 60);
  assert.deepEqual([p.at.t0, p.at.t1, p.at.t2].map(date), [21, 22, 23]);
  assert.deepEqual(planDays(tasks(180), week([10, 10], 2), 60).over, ['t0'], 'no empty day left');
});

test('closed days are skipped, but a pinned task can sit on one', () => {
  const days = week([], 3).map((d, i) => ({ ...d, open: i !== 1 }));
  const p = planDays(tasks(60, 60, 60), days, 60, { t2: days[1].day });
  assert.deepEqual([p.at.t0, p.at.t1, p.at.t2].map(date), [21, 23, 22]);
});

test('order gives way before a task is left out', () => {
  // in order, 60 then 30 then 60 needs three days; two are enough if the 30s share
  const p = planDays(tasks(30, 60, 30), week([], 2), 60);
  assert.deepEqual(p.over, []);
  assert.equal(planDays(tasks(30, 30, 60, 60), week([30, 30, 0], 3), 60).over.length, 1, 'short ones fill the busy days');
  assert.deepEqual(planDays(tasks(60, 60, 60), week([], 2), 60).over, ['t2']);
  assert.deepEqual(planDays(tasks(30), [], 60), { at: {}, over: ['t0'] });
});

test('random plans: every task is placed once or named, and no day goes over', () => {
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  const sizes = [5, 15, 30, 45, 60, 90, 120, 180];
  for (let run = 0; run < 600; run++) {
    const list = tasks(...Array.from({ length: rnd(14) }, () => sizes[rnd(8)]));
    const days = week([], 1 + rnd(12)).map((d) => ({ ...d, busy: rnd(3) ? 0 : sizes[rnd(8)], open: rnd(5) > 0 }));
    const limit = [30, 60, 120][rnd(3)];
    const p = planDays(list, days, limit);
    assert.deepEqual([...Object.keys(p.at), ...p.over].sort(), list.map((t) => t.id).sort());
    for (const d of days) {
      const here = list.filter((t) => p.at[t.id] === d.day);
      const sum = here.reduce((a, t) => a + t.minutes, 0);
      if (here.length) assert.ok(d.open && (d.busy + sum <= limit || (here.length === 1 && d.busy === 0)));
    }
    for (const id of p.over) {
      const m = list.find((t) => t.id === id)!.minutes;
      assert.ok(!days.some((d) => d.open && d.busy === 0 && !Object.values(p.at).includes(d.day)), `an empty day was left while ${m} min didn't fit`);
    }
  }
});

test('a long list over three months plans quickly', () => {
  const t = Date.now();
  const p = planDays(tasks(...Array.from({ length: 200 }, (_, i) => 15 + (i % 4) * 15)), daysBetween(startOfDay(at(1)), addDays(at(1), 90)).map((day) => ({ day, busy: 0, open: true })), 240);
  assert.equal(p.over.length, 0);
  assert.ok(Date.now() - t < 500);
});
