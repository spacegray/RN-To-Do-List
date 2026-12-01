import { create } from 'zustand';
import type { HostInstance } from 'react-native';

/*
 * Dragging a task onto another list: lists on the shelf register as drop targets; while a task is dragged, the
 * target under the pointer lights up, and dropping there moves the task.
 */

type Rect = { x: number; y: number; w: number; h: number };

export const useDrag = create<{ taskId: string | null; overList: string | null }>()(() => ({ taskId: null, overList: null }));

const targets = new Map<string, HostInstance>();
let rects: { id: string; r: Rect }[] = [];

/** Ref callback for a list on the shelf that a task can be dropped onto. */
export const dropTarget = (listId: string) => (node: HostInstance | null) => {
  if (node) targets.set(listId, node); else targets.delete(listId);
};

/** Measures every target once, when a drag starts. */
export function measureTargets() {
  rects = [];
  for (const [id, node] of targets) {
    node.measureInWindow?.((x, y, w, h) => { if (w && h) rects.push({ id, r: { x, y, w, h } }); });
  }
}

/** The list under a point (window coordinates), if any. */
export function listAt(x: number, y: number): string | null {
  const hit = rects.find(({ r }) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  return hit?.id ?? null;
}
