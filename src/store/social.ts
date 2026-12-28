import { SOCIAL } from '../lib/folders';
import { stagePosts } from '../lib/socialPosts';
import { useDrafts } from './drafts';
import { useNotes } from './notes';
import type { Task } from './tasks';
import { useUI } from './ui';

export function sendToStaging(tasks: Pick<Task, 'id' | 'title'>[]) {
  const selected = tasks.filter((t) => t.title.trim());
  if (!selected.length) return;
  const drafts = useDrafts.getState();
  drafts.set('notes.search', '');
  drafts.set('notes.folder', SOCIAL);
  useUI.getState().setTab('notes');
  useNotes.setState((s) => {
    const result = stagePosts(s.notes, selected, Date.now());
    if (s.lastDeleted && result.notes.some((n) => n.id === s.lastDeleted?.id)) return { ...result, lastDeleted: null };
    return result;
  });
}
