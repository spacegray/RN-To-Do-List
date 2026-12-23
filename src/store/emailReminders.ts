/**
 * "Email me" for tasks: at the due time, an hour before or a day before. The choice lives in the account (the server
 * sends the email), so it needs a signed-in person and isn't kept on the device.
 */
import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { nextReminder, reminderLabel } from '../lib/emailReminders';
import { useAuth } from './auth';
import { useUI } from './ui';

type State = {
  /** task id → minutes before the due time */
  byTask: Record<string, number>;
  /** false when this server doesn't send reminders; the button hides */
  available: boolean;
  /** steps through off, at the due time, an hour before, a day before */
  cycle: (taskId: string) => Promise<void>;
};

const MISSING = new Set(['PGRST205', '42P01']); // the table isn't there

export const useEmailReminders = create<State>()((set, get) => ({
  byTask: {},
  available: true,
  cycle: async (taskId) => {
    const user = useAuth.getState().session?.user;
    const toast = useUI.getState().showToast;
    if (!supabase || !user) { toast({ message: 'Sign in to get reminders by email' }); return; }
    const was = get().byTask[taskId];
    const next = nextReminder(was);
    const put = (v: number | undefined) => set((s) => {
      const byTask = { ...s.byTask };
      if (v === undefined) delete byTask[taskId]; else byTask[taskId] = v;
      return { byTask };
    });
    put(next);
    const { error } = next === undefined
      ? await supabase.from('email_reminders').delete().eq('task_id', taskId)
      : await supabase.from('email_reminders').upsert({ task_id: taskId, minutes_before: next, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' });
    if (useAuth.getState().session?.user.id !== user.id) return;
    if (error) {
      if (get().byTask[taskId] === next) put(was); // unless it was tapped again meanwhile
      if (MISSING.has(error.code)) set({ available: false });
      toast({ message: MISSING.has(error.code) ? "Email reminders aren't on yet" : "Couldn't save the email reminder. Try again when you're online" });
    } else if (next !== undefined) toast({ message: `We'll email you ${reminderLabel(next).toLowerCase()}` });
  },
}));

async function load(userId: string | undefined) {
  useEmailReminders.setState({ byTask: {}, available: true });
  if (!supabase || !userId) return;
  const { data, error } = await supabase.from('email_reminders').select('task_id, minutes_before');
  if (useAuth.getState().session?.user.id !== userId) return;
  if (error) { if (MISSING.has(error.code)) useEmailReminders.setState({ available: false }); return; }
  useEmailReminders.setState((s) => ({ byTask: { ...Object.fromEntries(data.map((r) => [r.task_id, r.minutes_before])), ...s.byTask } }));
}

if (supabase) {
  let last: string | undefined;
  const check = () => { const id = useAuth.getState().session?.user.id; if (id !== last) { last = id; void load(id); } };
  useAuth.subscribe(check);
  check();
}
