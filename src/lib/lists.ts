/*
 * Rules for multiple lists and the shelf, as pure functions (no React Native imports, so they run under `node --test`).
 * src/store/lists.ts wires them to the app.
 */

export const LIST_COLORS = ['violet', 'coral', 'pink', 'lime', 'sky', 'mint', 'sun', 'taupe'] as const;
export type ListColor = (typeof LIST_COLORS)[number];
export const LIST_KINDS = ['personal', 'work', 'school'] as const;
export type ListKind = (typeof LIST_KINDS)[number];
export type SortMode = 'smart' | 'manual';
export const isSortMode = (v: unknown): v is SortMode => v === 'smart' || v === 'manual';

/**
 * How many lists can be active at once; null means no limit. Off for now: there's no paid plan to upgrade to, and
 * lists cost next to nothing to store. Revisit with subscription tiers (phase 7.5) or settings (see docs/ROADMAP.md).
 * Lists saved to the shelf never count.
 */
export const MAX_ACTIVE: number | null = null;

export type TaskList = {
  id: string;
  name: string;
  color: ListColor;
  emoji: string | null;
  kind: ListKind;
  position: number;
  /** 'smart' (priority, then due time) or 'manual' (the person's own order, by task position) */
  sortMode: SortMode;
  /** saved to the shelf (archived) at this time; null while active */
  archivedAt: number | null;
  createdAt: number;
  /** last change that should sync (ms); the newest change wins */
  changedAt: number;
  /** the list the app made on its own, so the first sync can fold it into the account's own first list */
  starter?: boolean;
};

export const isColor = (v: unknown): v is ListColor => LIST_COLORS.includes(v as ListColor);
export const isKind = (v: unknown): v is ListKind => LIST_KINDS.includes(v as ListKind);

/** Active lists first by position, then by creation; saved lists newest-saved first. */
export function activeLists(lists: TaskList[]): TaskList[] {
  return lists.filter((l) => l.archivedAt == null).sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);
}
export function savedLists(lists: TaskList[]): TaskList[] {
  return lists.filter((l) => l.archivedAt != null).sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0));
}

export const canAddActive = (lists: TaskList[], max: number | null = MAX_ACTIVE) => max == null || activeLists(lists).length < max;

/** What to say when the limit stops a new active list. */
export const fullMessage = (max: number | null = MAX_ACTIVE) => `You have ${max} lists. Save one to the shelf to make room.`;
export const nextPosition = (lists: TaskList[]) => lists.reduce((m, l) => Math.max(m, l.position), -1) + 1;

/** A list name that isn't blank or overlong, and doesn't repeat another list's name exactly. */
export function cleanListName(name: string, lists: TaskList[], ownId?: string): string {
  const base = name.trim().replace(/\s+/g, ' ').slice(0, 100).replace(/[\uD800-\uDBFF]$/, '') || 'Untitled list';
  const taken = new Set(lists.filter((l) => l.id !== ownId).map((l) => l.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base.slice(0, 95)} ${n}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Where a list's tasks go: the list itself if it exists, otherwise the first active list. */
export function homeFor(listId: string, lists: TaskList[]): string | null {
  if (lists.some((l) => l.id === listId)) return listId;
  return activeLists(lists)[0]?.id ?? lists[0]?.id ?? null;
}

/**
 * Tasks that point at no list (from before lists existed, or a list removed on another device) move to the first
 * active list. The change stamp stays as it is: this is housekeeping, not an edit to send.
 */
export function homeStrays<T extends { listId: string }>(tasks: T[], lists: TaskList[]): T[] {
  const known = new Set(lists.map((l) => l.id));
  if (tasks.every((t) => known.has(t.listId))) return tasks;
  const home = homeFor('', lists);
  if (!home) return tasks;
  return tasks.map((t) => (known.has(t.listId) ? t : { ...t, listId: home }));
}

/**
 * On sync: if this device still has only the app's own untouched starter list (never sent), and the account already
 * has lists, the starter folds into the account's first list instead of adding a second "Tasks". Returns null when
 * there's nothing to fold.
 */
export function foldStarter<T extends { listId: string }>(
  lists: TaskList[], tasks: T[], sentLists: Record<string, number>,
): { lists: TaskList[]; tasks: T[]; from: string; to: string } | null {
  const starter = lists.find((l) => l.starter && l.changedAt <= l.createdAt && !(l.id in sentLists));
  if (!starter) return null;
  const target = activeLists(lists.filter((l) => l.id in sentLists))[0];
  if (!target) return null;
  return {
    lists: lists.filter((l) => l.id !== starter.id),
    tasks: tasks.map((t) => (t.listId === starter.id ? { ...t, listId: target.id } : t)),
    from: starter.id,
    to: target.id,
  };
}

/** Progress for the shelf: finished and total tasks per list. */
export function listCounts(tasks: { listId: string; done: boolean }[]): Record<string, { done: number; total: number }> {
  const out: Record<string, { done: number; total: number }> = {};
  for (const t of tasks) {
    const c = (out[t.listId] ??= { done: 0, total: 0 });
    c.total += 1;
    if (t.done) c.done += 1;
  }
  return out;
}

/** The file cabinet's drawers: active lists grouped by kind, then saved lists in their own drawer. */
export function drawers(lists: TaskList[]): { key: ListKind | 'saved'; lists: TaskList[] }[] {
  const active = activeLists(lists);
  return [
    ...LIST_KINDS.map((k) => ({ key: k, lists: active.filter((l) => l.kind === k) })),
    { key: 'saved' as const, lists: savedLists(lists) },
  ];
}
