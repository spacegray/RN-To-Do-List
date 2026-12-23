import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { taskFromUrl } from '../lib/emailReminders';
import { isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from '../store/auth';
import { useTasks } from '../store/tasks';
import { useLists } from '../store/lists';
import { useUI } from '../store/ui';

function fromAddress(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const { id, clean } = taskFromUrl(window.location.href);
  if (window.location.search.includes('task=')) window.history.replaceState(window.history.state, '', clean);
  return id;
}

/** Opens the task a reminder email links to, as soon as it's on this device (after signing in and syncing, if need be). */
export function TaskLink() {
  const [id, setId] = useState(fromAddress);
  useEffect(() => {
    if (!id) return;
    const open = () => {
      if (isSupabaseConfigured && !useAuth.getState().session) return; // sign-in comes first
      const t = useTasks.getState().tasks.find((x) => x.id === id);
      if (!t) return;
      setId(null);
      useUI.getState().closeLanding();
      useUI.getState().setTab('tasks');
      useUI.getState().closeCalendar();
      useLists.getState().select(t.listId);
      useUI.setState({ focusTask: t.id });
    };
    const stops = [useTasks.subscribe(open), useAuth.subscribe(open)];
    open();
    return () => stops.forEach((stop) => stop());
  }, [id]);
  return null;
}
