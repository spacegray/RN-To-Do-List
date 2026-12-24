import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { uuid } from './storage';
import { withUuids } from '../lib/sync';
import { persisted } from './persist';
import { parseTask, type Priority } from '../lib/parseTask';
import { cancelReminder, scheduleReminder } from '../lib/reminders';

export type Task = {
  id: string;
  /** the list it's on ('' until one is assigned: see tidyLists) */
  listId: string;
  /** place in a hand-ordered list (lower first); unused in smart order */
  position: number;
  title: string;
  done: boolean;
  due: number | null;
  tag: string | null;
  priority: Priority;
  createdAt: number;
  completedAt: number | null;
  notifId: string | null;
  fired: boolean;
  /** last change that should sync (ms); the newest change wins */
  changedAt: number;
  /** one of the app's starter tasks */
  sample?: boolean;
};

export type TaskFilter = 'all' | 'today' | 'done';

type TasksState = {
  tasks: Task[];
  filter: TaskFilter;
  lastDeleted: { task: Task; index: number } | null;
  add: (input: string, listId: string) => Task | null;
  /** several at once ("Buy stamps. Call the bank"), shown in the order they were typed */
  addMany: (inputs: string[], listId: string, opts?: { position?: number; due?: (parsedDue: number | null) => number | null; now?: Date; asTyped?: boolean }) => Task[];
  /** saves hand-order positions (from lib/order) */
  setPositions: (positions: Map<string, number>) => void;
  toggle: (id: string) => void;
  rename: (id: string, title: string) => void;
  cyclePriority: (id: string) => void;
  remove: (id: string) => void;
  undoRemove: () => void;
  /** gives tasks new due times, or none; the function it returns puts back the ones nobody has changed since */
  setDue: (dues: Map<string, number | null>) => () => void;
  /** clears finished tasks from one list */
  clearDone: (listId: string) => number;
  moveTo: (ids: string[], listId: string) => void;
  removeMany: (ids: string[]) => void;
  /** undo for removeMany */
  lastBatch: Task[] | null;
  undoBatch: () => void;
  setFilter: (f: TaskFilter) => void;
  markFired: (id: string) => void;
};

const order: Priority[] = ['normal', 'high', 'low'];
const SAMPLE_TITLES = ['Send the café invoice', 'Pick up film from the lab', 'Try the "?" button for a tour', 'Morning run, 5 km'];

/** The examples the demo starts with. */
export const starterTasks = (): Task[] => {
  const now = Date.now();
  const at = (h: number, m = 0, addDays = 0) => {
    const d = new Date(); d.setDate(d.getDate() + addDays); d.setHours(h, m, 0, 0);
    if (d.getTime() < now) d.setDate(d.getDate() + 1);
    return d.getTime();
  };
  const base = { listId: '', position: 0, completedAt: null, notifId: null, fired: false, createdAt: now, changedAt: now, sample: true };
  return [
    { ...base, id: uuid(), title: 'Send the café invoice', done: false, due: at(14), tag: 'work', priority: 'high' },
    { ...base, id: uuid(), title: 'Pick up film from the lab', done: false, due: null, tag: 'errands', priority: 'normal' },
    { ...base, id: uuid(), title: 'Try the "?" button for a tour', done: false, due: null, tag: null, priority: 'low' },
    { ...base, id: uuid(), title: 'Morning run, 5 km', done: true, due: null, tag: 'health', priority: 'normal', completedAt: now },
  ];
};

export const useTasks = create<TasksState>()(
  persist(
    (set, get) => ({
      tasks: starterTasks(),
      filter: 'all',
      lastDeleted: null,
      lastBatch: null,

      add: (input, listId) => get().addMany([input], listId)[0] ?? null,

      addMany: (inputs, listId, opts = {}) => {
        const now = Date.now();
        const made = inputs.map((s) => s.trim()).filter(Boolean).map((text, i): Task => {
          // "Keep as typed": the words stay exactly as written, with no date, tag or priority read from them
          const p = opts.asTyped ? { title: text, due: null, tag: null, priority: 'normal' as Priority } : parseTask(text, opts.now);
          const due = opts.due ? opts.due(p.due) : p.due;
          // the first one typed is the newest, so ties sort in typed order (and in hand order, typed order too)
          return {
            id: uuid(), listId, position: (opts.position ?? 0) + i, title: p.title, done: false, due, tag: p.tag, priority: p.priority,
            createdAt: now - i, changedAt: now, completedAt: null, notifId: null, fired: false,
          };
        });
        if (!made.length) return made; // the original app saved blank tasks
        set((s) => ({ tasks: [...made, ...s.tasks] }));
        for (const task of made) {
          if (!task.due) continue;
          scheduleReminder({ title: 'Task due', body: task.title, at: task.due }).then((notifId) => {
            if (notifId) set((s) => ({ tasks: s.tasks.map((t) => (t.id === task.id ? { ...t, notifId } : t)) }));
          });
        }
        return made;
      },

      toggle: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== id) return t;
            const done = !t.done;
            if (done && t.notifId) cancelReminder(t.notifId);
            return { ...t, done, completedAt: done ? Date.now() : null, notifId: done ? null : t.notifId, changedAt: Date.now() };
          }),
        })),

      rename: (id, title) => {
        const clean = title.trim();
        if (!clean) return;
        set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, title: clean, changedAt: Date.now() } : t)) }));
      },

      cyclePriority: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, priority: order[(order.indexOf(t.priority) + 1) % order.length], changedAt: Date.now() } : t)),
        })),

      remove: (id) => {
        const index = get().tasks.findIndex((t) => t.id === id);
        if (index < 0) return;
        const task = get().tasks[index];
        if (task.notifId) cancelReminder(task.notifId);
        set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id), lastDeleted: { task: { ...task, notifId: null }, index } }));
      },

      undoRemove: () => {
        const last = get().lastDeleted;
        if (!last) return;
        set((s) => {
          const tasks = [...s.tasks];
          // a fresh stamp, so the restore wins over a delete that may already have synced
          const back = { ...last.task, changedAt: Date.now() };
          const already = tasks.findIndex((t) => t.id === back.id);
          if (already >= 0) tasks[already] = back; // never two copies
          else tasks.splice(Math.min(last.index, tasks.length), 0, back);
          return { tasks, lastDeleted: null };
        });
      },

      setDue: (dues) => {
        const before = new Map(get().tasks.filter((t) => dues.has(t.id) && !t.done).map((t) => [t.id, t.due]));
        const apply = (next: Map<string, number | null>, only: (t: Task) => boolean) => {
          const hit = get().tasks.filter((t) => next.has(t.id) && only(t));
          const ids = new Set(hit.map((t) => t.id));
          for (const t of hit) if (t.notifId) cancelReminder(t.notifId);
          set((s) => ({ tasks: s.tasks.map((t) => (ids.has(t.id) ? { ...t, due: next.get(t.id)!, notifId: null, fired: (next.get(t.id) ?? Infinity) <= Date.now(), changedAt: Date.now() } : t)) })); // a time already gone doesn't remind
          for (const t of hit) {
            const at = next.get(t.id);
            if (!at || at <= Date.now()) continue;
            scheduleReminder({ title: 'Task due', body: t.title, at }).then((notifId) => {
              if (notifId) set((s) => ({ tasks: s.tasks.map((x) => (x.id === t.id ? { ...x, notifId } : x)) }));
            });
          }
        };
        apply(dues, (t) => !t.done);
        return () => apply(before, (t) => t.due === dues.get(t.id));
      },

      clearDone: (listId) => {
        const gone = (t: Task) => t.done && t.listId === listId;
        const n = get().tasks.filter(gone).length;
        set((s) => ({ tasks: s.tasks.filter((t) => !gone(t)) }));
        return n;
      },

      setPositions: (positions) => {
        if (!positions.size) return;
        const now = Date.now();
        set((s) => ({ tasks: s.tasks.map((t) => (positions.has(t.id) ? { ...t, position: positions.get(t.id)!, changedAt: now } : t)) }));
      },

      moveTo: (ids, listId) => {
        const pick = new Set(ids);
        set((s) => ({ tasks: s.tasks.map((t) => (pick.has(t.id) && t.listId !== listId ? { ...t, listId, changedAt: Date.now() } : t)) }));
      },

      removeMany: (ids) => {
        const pick = new Set(ids);
        const gone = get().tasks.filter((t) => pick.has(t.id));
        for (const t of gone) if (t.notifId) cancelReminder(t.notifId);
        set((s) => ({ tasks: s.tasks.filter((t) => !pick.has(t.id)), lastBatch: gone.map((t) => ({ ...t, notifId: null })) }));
      },

      undoBatch: () => {
        const last = get().lastBatch;
        if (!last) return;
        const now = Date.now();
        const ids = new Set(last.map((t) => t.id));
        set((s) => ({ tasks: [...last.map((t) => ({ ...t, changedAt: now })), ...s.tasks.filter((t) => !ids.has(t.id))], lastBatch: null }));
      },

      setFilter: (filter) => set({ filter }),
      markFired: (id) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, fired: true } : t)) })),
    }),
    persisted('tasks', {
      version: 4,
      partialize: (s) => ({ tasks: s.tasks, filter: s.filter }),
      // v2: UUIDs and change stamps for sync; the starter tasks are recognised by title
      // v3: tasks belong to a list; '' until tidyLists puts them on the first one
      migrate: (saved) => {
        const v = (saved ?? {}) as { tasks?: Task[]; filter?: TaskFilter };
        const tasks = Array.isArray(v.tasks)
          ? withUuids(v.tasks).map((t) => ({
            ...t, listId: typeof t.listId === 'string' ? t.listId : '', position: typeof t.position === 'number' ? t.position : 0, changedAt: t.changedAt ?? t.createdAt,
            sample: t.sample ?? SAMPLE_TITLES.includes(t.title),
          }))
          : starterTasks();
        return { tasks, filter: v.filter ?? 'all' };
      },
    }),
  ),
);

/** Derived selectors live outside the store so components re-render only on what they use. */
export function isToday(ts: number | null) {
  if (!ts) return false;
  const d = new Date(ts); const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
}

const rank: Record<Priority, number> = { high: 0, normal: 1, low: 2 };

export function visibleTasks(tasks: Task[], filter: TaskFilter, now = Date.now(), mode: 'smart' | 'manual' = 'smart'): Task[] {
  const list = filter === 'done' ? tasks.filter((t) => t.done)
    : filter === 'today' ? tasks.filter((t) => !t.done && (isToday(t.due) || (t.due !== null && t.due < now)))
    : tasks;
  // hand order: open tasks by position, finished tasks sink
  if (mode === 'manual') {
    return [...list].sort((a, b) => Number(a.done) - Number(b.done) || a.position - b.position || b.createdAt - a.createdAt);
  }
  // smart order: open tasks first, then by priority, then by due time; finished tasks sink
  return [...list].sort((a, b) =>
    Number(a.done) - Number(b.done)
    || (a.done ? (b.completedAt ?? 0) - (a.completedAt ?? 0) : rank[a.priority] - rank[b.priority])
    || (a.due ?? Infinity) - (b.due ?? Infinity)
    || b.createdAt - a.createdAt);
}
