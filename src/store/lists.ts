import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { uuid } from './storage';
import { changedInOtherTab, persisted } from './persist';
import { useTasks, type Task } from './tasks';
import { dedupeById } from '../lib/sync';
import {
  activeLists, canAddActive, cleanListName, fullMessage, homeStrays, isColor, isKind, nextPosition,
  type ListColor, type ListKind, type SortMode, type TaskList,
} from '../lib/lists';

export type { TaskList } from '../lib/lists';

/*
 * The person's to-do lists. Tasks carry a `listId`; this store holds the lists themselves, which one is open, and
 * the undo for a deleted list. Lists saved to the shelf (archived) keep their tasks and sync like any other list.
 */

type Result = { ok: true; id: string } | { ok: false; reason: string };

type ListsState = {
  lists: TaskList[];
  currentId: string;
  lastDeleted: { list: TaskList; tasks: Task[] } | null;
  select: (id: string) => void;
  create: (p: { name: string; color: ListColor; kind: ListKind; emoji?: string | null }) => Result;
  update: (id: string, p: Partial<Pick<TaskList, 'name' | 'color' | 'kind' | 'emoji'>>) => void;
  /** a copy with the same tasks; `fresh` unchecks them all ("Use again") */
  duplicate: (id: string, fresh?: boolean) => Result;
  archive: (id: string) => Result;
  restore: (id: string) => Result;
  remove: (id: string) => Result;
  undoRemove: () => void;
  setSortMode: (id: string, mode: SortMode) => void;
};

const starter = (): TaskList => {
  const now = Date.now();
  return { id: uuid(), name: 'Tasks', color: 'violet', emoji: null, kind: 'personal', position: 0, sortMode: 'smart', archivedAt: null, createdAt: now, changedAt: now, starter: true };
};

/** Another active list to open when the current one goes away. */
const fallback = (lists: TaskList[], not: string) => activeLists(lists).find((l) => l.id !== not)?.id ?? '';

export const useLists = create<ListsState>()(
  persist(
    (set, get) => {
      const first = starter();
      return {
        lists: [first],
        currentId: first.id,
        lastDeleted: null,

        select: (currentId) => set({ currentId }),

        create: ({ name, color, kind, emoji = null }) => {
          const { lists } = get();
          if (!canAddActive(lists)) return { ok: false, reason: fullMessage() };
          const now = Date.now();
          const list: TaskList = {
            id: uuid(), name: cleanListName(name, lists), color, kind, emoji, position: nextPosition(lists), sortMode: 'smart',
            archivedAt: null, createdAt: now, changedAt: now,
          };
          set({ lists: [...lists, list], currentId: list.id });
          return { ok: true, id: list.id };
        },

        update: (id, p) => set((s) => ({
          lists: s.lists.map((l) => (l.id !== id ? l : {
            ...l,
            ...(p.name !== undefined ? { name: cleanListName(p.name, s.lists, id) } : null),
            ...(p.color && isColor(p.color) ? { color: p.color } : null),
            ...(p.kind && isKind(p.kind) ? { kind: p.kind } : null),
            ...(p.emoji !== undefined ? { emoji: p.emoji || null } : null),
            changedAt: Date.now(),
          })),
        })),

        duplicate: (id, fresh = false) => {
          const { lists } = get();
          const src = lists.find((l) => l.id === id);
          if (!src) return { ok: false, reason: 'That list is gone.' };
          if (!canAddActive(lists)) return { ok: false, reason: fullMessage() };
          const now = Date.now();
          const copy: TaskList = {
            ...src, id: uuid(), name: cleanListName(fresh ? src.name : `${src.name} copy`, lists), position: nextPosition(lists),
            archivedAt: null, createdAt: now, changedAt: now, starter: undefined,
          };
          const tasks = useTasks.getState().tasks.filter((t) => t.listId === id).map((t, i): Task => ({
            ...t, id: uuid(), listId: copy.id, createdAt: now - i, changedAt: now, notifId: null, sample: undefined,
            ...(fresh ? { done: false, completedAt: null, due: null, fired: false } : null),
          }));
          set({ lists: [...lists, copy], currentId: copy.id });
          useTasks.setState((s) => ({ tasks: [...tasks, ...s.tasks] }));
          return { ok: true, id: copy.id };
        },

        archive: (id) => {
          const { lists, currentId } = get();
          if (activeLists(lists).length <= 1) return { ok: false, reason: 'Keep at least one list out. Make another first.' };
          set({
            lists: lists.map((l) => (l.id === id ? { ...l, archivedAt: Date.now(), changedAt: Date.now() } : l)),
            currentId: currentId === id ? fallback(lists, id) : currentId,
          });
          return { ok: true, id };
        },

        restore: (id) => {
          const { lists } = get();
          if (!canAddActive(lists)) return { ok: false, reason: fullMessage() };
          set({
            lists: lists.map((l) => (l.id === id ? { ...l, archivedAt: null, position: nextPosition(lists), changedAt: Date.now() } : l)),
            currentId: id,
          });
          return { ok: true, id };
        },

        remove: (id) => {
          const { lists, currentId } = get();
          const list = lists.find((l) => l.id === id);
          if (!list) return { ok: false, reason: 'That list is gone.' };
          const rest = lists.filter((l) => l.id !== id);
          if (!activeLists(rest).length) return { ok: false, reason: 'Keep at least one list out. Make another first.' };
          const tasks = useTasks.getState().tasks.filter((t) => t.listId === id);
          set({ lists: rest, currentId: currentId === id ? fallback(lists, id) : currentId, lastDeleted: { list, tasks } });
          useTasks.setState((s) => ({ tasks: s.tasks.filter((t) => t.listId !== id) }));
          return { ok: true, id };
        },

        setSortMode: (id, sortMode) => set((s) => ({
          lists: s.lists.map((l) => (l.id === id && l.sortMode !== sortMode ? { ...l, sortMode, changedAt: Date.now() } : l)),
        })),

        undoRemove: () => {
          const last = get().lastDeleted;
          if (!last) return;
          const now = Date.now();
          // fresh stamps, so the restore wins over a delete that may already have synced
          set((s) => ({ lists: [...s.lists, { ...last.list, changedAt: now }], currentId: last.list.id, lastDeleted: null }));
          useTasks.setState((s) => ({ tasks: [...last.tasks.map((t) => ({ ...t, changedAt: now })), ...s.tasks] }));
        },
      };
    },
    persisted('lists', {
      version: 2,
      partialize: ({ lists, currentId }) => ({ lists, currentId }),
      // v2: lists remember smart or hand order
      migrate: (saved) => {
        const v = (saved ?? {}) as { lists?: TaskList[]; currentId?: string };
        return {
          lists: Array.isArray(v.lists) ? v.lists.map((l) => ({ ...l, sortMode: l.sortMode ?? 'smart' })) : [],
          currentId: v.currentId ?? '',
        };
      },
    }),
  ),
);

/** The open list, falling back to the first active one. */
export const selectCurrent = (s: ListsState): TaskList | undefined =>
  s.lists.find((l) => l.id === s.currentId && l.archivedAt == null) ?? activeLists(s.lists)[0];

/** Keeps every task pointing at a real list (old tasks, or a list removed elsewhere). */
export function tidyLists() {
  const { lists } = useLists.getState();
  if (!lists.length) {
    const first = starter();
    useLists.setState({ lists: [first], currentId: first.id });
  }
  const tasks = useTasks.getState().tasks;
  const homed = homeStrays(dedupeById(tasks), useLists.getState().lists);
  if (homed !== tasks) useTasks.setState({ tasks: homed });
}

// once both stores have loaded, and whenever lists change (another tab, a sync)
function whenBothLoaded(fn: () => void) {
  let n = 0;
  const done = () => { n += 1; if (n === 2) fn(); };
  for (const st of [useLists, useTasks]) {
    if (st.persist.hasHydrated()) done(); else { const off = st.persist.onFinishHydration(() => { off(); done(); }); }
  }
}
whenBothLoaded(() => {
  // save right away: an unsaved starter list gets a new ID on every load (and a different one in each tab), which
  // strands tasks added to it
  useLists.setState((s) => ({ currentId: s.currentId }));
  tidyLists();
  // Another tab saves its lists and tasks one after the other. Tidying in between would re-home tasks that tab just
  // cleared and save them back, so wait until the rest has arrived.
  let later: ReturnType<typeof setTimeout> | undefined;
  useLists.subscribe((s, p) => {
    if (s.lists === p.lists) return;
    clearTimeout(later);
    if (changedInOtherTab()) later = setTimeout(tidyLists, 1500);
    else tidyLists();
  });
});

/** Back to one empty starter list ("Start fresh" when this device held someone else's things). */
export function resetLists() {
  const first = starter();
  useLists.setState({ lists: [first], currentId: first.id, lastDeleted: null });
}
