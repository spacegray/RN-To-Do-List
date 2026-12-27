import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useNotes } from '../store/notes';
import { useTasks } from '../store/tasks';
import { isSheet } from '../lib/noteForm';
import { useUI } from '../store/ui';
import { notifyNow } from '../lib/reminders';
import { ring } from '../lib/sounds';

/**
 * Checks for due reminders every 15 seconds and when the app comes back to the
 * foreground. Each one shows an in-app banner once (and a browser notification
 * on the web, when allowed) and rings with the picked alert sound. Phones also get the scheduled system notification.
 * While the screen saver is up the banner waits, and the browser notification doesn't say what it's about.
 */
export function ReminderWatcher() {
  useEffect(() => {
    const told = new Set<string>(); // announced without a name while the screen saver was up
    const check = () => {
      const now = Date.now();
      const { showToast, setTab } = useUI.getState();
      const notes = useNotes.getState();
      const tasks = useTasks.getState();
      const dueNote = (n: (typeof notes.notes)[number]) => !!n.reminder && !n.fired && n.reminder <= now;
      const dueTask = (t: (typeof tasks.tasks)[number]) => !!t.due && !t.done && !t.fired && t.due <= now && (now - t.due < 6 * 3600000 || told.has(t.id));
      if (useUI.getState().saver) {
        const fresh = [...notes.notes.filter(dueNote), ...tasks.tasks.filter(dueTask)].filter((x) => !told.has(x.id));
        for (const x of fresh) told.add(x.id);
        if (fresh.length) notifyNow('Plan & Figure', fresh.length === 1 ? 'You have a reminder.' : `You have ${fresh.length} reminders.`, ring());
        return;
      }
      const note = notes.notes.find(dueNote);
      if (note) {
        notes.markFired(note.id);
        if (!told.delete(note.id)) notifyNow(note.title || 'Note reminder', note.body.slice(0, 120), ring());
        showToast({ message: `Reminder: ${note.title || 'a note'}`, tone: 'reminder', action: { label: 'Open', run: () => { setTab(isSheet(note) ? 'docs' : 'notes'); notes.open(note.id); } } });
        return;
      }
      const task = tasks.tasks.find(dueTask);
      if (task) {
        tasks.markFired(task.id);
        if (!told.delete(task.id)) notifyNow('Task due', task.title, ring());
        showToast({ message: `Due now: ${task.title}`, tone: 'reminder', action: { label: 'View', run: () => setTab('tasks') } });
      }
    };
    const timer = setInterval(check, 15000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    const first = setTimeout(check, 1500);
    const back = useUI.subscribe((s, p) => { if (p.saver && !s.saver) setTimeout(check, 700); }); // what waited for the screen saver
    return () => { back(); clearInterval(timer); clearTimeout(first); sub.remove(); };
  }, []);
  return null;
}
