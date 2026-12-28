import type { Note } from '../store/notes';
import type { Task } from '../store/tasks';
import { SOCIAL } from './folders.ts';
import { stableUuid } from './sync.ts';

// The task owns the calendar time. Derive a stable note ID so edits to either
// title don't break the association and sending the same task reopens its draft.
export const postId = (taskId: string) => stableUuid('social-post:' + taskId);

export function stagePosts(notes: Note[], tasks: Pick<Task, 'id' | 'title'>[], now: number) {
  const sources = new Map(tasks.filter((t) => t.title.trim()).map((t) => [postId(t.id), t.title.trim()]));
  const existing = new Set(notes.map((n) => n.id));
  const fresh: Note[] = [];
  for (const [id, title] of sources) {
    if (existing.has(id)) continue;
    fresh.push({
      id, title, folder: SOCIAL, body: '', calc: null, reminder: null, notifId: null, fired: false,
      pinned: false, createdAt: now, updatedAt: now, changedAt: now,
    });
  }
  // An existing draft might have been filed elsewhere. Bring it back without
  // touching the caption, photos, lock, or reminder.
  const filed = notes.map((n) => sources.has(n.id) && n.folder !== SOCIAL
    ? { ...n, folder: SOCIAL, changedAt: now } : n);
  return {
    notes: [...fresh, ...filed],
    editingId: sources.size === 1 ? Array.from(sources.keys())[0] : null,
  };
}
