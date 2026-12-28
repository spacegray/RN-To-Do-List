type Seen = { id: string; listId: string; title: string; done: boolean; due: number | null; completedAt: number | null };

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/** Mission Control's summary: what's late, what's left today, what got done today, and the next thing with a time. */
export function glance<T extends Seen>(tasks: T[], active: ReadonlySet<string>, now: number) {
  const open = tasks.filter((t): t is T & { due: number } => !t.done && t.due != null && active.has(t.listId));
  const ahead = open.filter((t) => t.due >= now).sort((a, b) => a.due - b.due);
  return {
    late: open.length - ahead.length,
    left: ahead.filter((t) => sameDay(t.due, now)).length,
    done: tasks.filter((t) => t.done && t.completedAt != null && active.has(t.listId) && sameDay(t.completedAt, now)).length,
    next: ahead[0] ?? null,
  };
}

/** Where the widget rests: stuck to a side, and kept on the screen whatever its height. */
export function dock(side: 'left' | 'right', at: number, box: { w: number; h: number }, screen: { w: number; top: number; bottom: number }, gap = 0) {
  const room = Math.max(0, screen.bottom - screen.top - box.h);
  return { x: side === 'left' ? gap : screen.w - box.w - gap, y: screen.top + Math.min(1, Math.max(0, at)) * room };
}

/** Letting go: the nearer side wins, unless it was thrown toward the other one. */
export function landing(x: number, y: number, vx: number, box: { w: number; h: number }, screen: { w: number; top: number; bottom: number }) {
  const side: 'left' | 'right' = Math.abs(vx) > 600 ? (vx < 0 ? 'left' : 'right') : x + box.w / 2 < screen.w / 2 ? 'left' : 'right';
  const room = Math.max(0, screen.bottom - screen.top - box.h);
  return { side, at: room ? Math.min(1, Math.max(0, (y - screen.top) / room)) : 0 };
}
