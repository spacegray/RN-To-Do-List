/*
 * Manual task order ("Mine"), as pure functions. Each task has a `position` number; lower comes first. Moving a task
 * gives it a number between its new neighbours, so only that task changes (and syncs). A list that has never been
 * ordered by hand takes its first positions from the order on screen.
 */

export type Orderable = { id: string; position: number };

const GAP = 1024;

/** A position between two neighbours (either may be missing at the ends). */
export function between(before: number | undefined, after: number | undefined): number {
  if (before == null && after == null) return 0;
  if (before == null) return after! - GAP;
  if (after == null) return before + GAP;
  return (before + after) / 2;
}

/** True when the list has never been ordered by hand (every position is still the same). */
export const unordered = (items: Orderable[]) => items.length > 1 && items.every((t) => t.position === items[0].position);

/** Positions that match `shown` exactly: 0, 1024, 2048… */
export function seed(shown: Orderable[]): Map<string, number> {
  return new Map(shown.map((t, i) => [t.id, i * GAP]));
}

/**
 * Moves `id` to `to` (an index in `shown`, the order on screen) and returns the new positions to save. When the
 * list is unordered, every shown task is numbered first (so the rest keep their places); otherwise only the moved task
 * changes. Returns an empty map when nothing moves.
 */
export function moveTo(shown: Orderable[], id: string, to: number): Map<string, number> {
  const from = shown.findIndex((t) => t.id === id);
  if (from < 0) return new Map();
  const target = Math.max(0, Math.min(to, shown.length - 1));
  if (target === from) return new Map();
  const fresh = unordered(shown) || shown.some((t, i) => i > 0 && t.position <= shown[i - 1].position);
  const base = fresh ? seed(shown) : new Map(shown.map((t) => [t.id, t.position]));
  const rest = shown.filter((t) => t.id !== id);
  const pos = (t: Orderable | undefined) => (t ? base.get(t.id) : undefined);
  const out = fresh ? new Map(base) : new Map<string, number>();
  const before = pos(rest[target - 1]), after = pos(rest[target]);
  const mid = between(before, after);
  // after ~50 moves into the same gap the halves run out of precision: renumber the whole list once instead
  if ((before != null && mid <= before) || (after != null && mid >= after)) {
    const order = [...rest.slice(0, target), shown[from], ...rest.slice(target)];
    const renumbered = seed(order);
    for (const [k, v] of renumbered) if (shown.find((t) => t.id === k)!.position !== v) out.set(k, v); else out.delete(k);
    return out;
  }
  out.set(id, mid);
  // keep only what actually changed
  for (const [k, v] of out) if (shown.find((t) => t.id === k)!.position === v) out.delete(k);
  return out;
}

/** Where a new task goes in a hand-ordered list: above everything. */
export const topPosition = (items: Orderable[]) => (items.length ? Math.min(...items.map((t) => t.position)) - GAP : 0);
