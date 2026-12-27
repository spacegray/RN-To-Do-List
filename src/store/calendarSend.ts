import { SendError, checkListed, deleteCalendar, findOrMakeCalendar, sendTasks, signature, wantedEvents, type Line, type SendFailure } from '../lib/calendarSend';
import { supabase } from '../lib/supabase';
import { isUntouchedSample } from '../lib/sync';
import { SAY, askToSend, canSend, dropToken, sameTurn, sendToken, useGoogleCalendar } from './googleCalendar';
import { useAuth } from './auth';
import { useLists } from './lists';
import { useSync } from './sync';
import { useTasks } from './tasks';
import { useUI } from './ui';

/*
 * Keeps the app's calendar in Google the same as the tasks here (rules in lib/calendarSend). It runs in the browser
 * with a permission that lasts about an hour, so changes made after that wait for the next tap on Sync.
 */

const WHY: Record<Exclude<SendFailure, 'stopped'>, string> = {
  expired: 'Google’s permission ran out. Tap Sync to send your latest changes.',
  gone: 'The Plan & Figure calendar isn’t in your Google Calendar anymore. Tap Send my tasks to make a new one.',
  slow: 'Google asked for a pause. Tap Sync in a few minutes to send the rest.',
  denied: 'Google didn’t allow the change. Tap Sync to try again.',
  failed: 'Couldn’t reach Google. Check your connection, then tap Sync.',
};
const set = useGoogleCalendar.setState;

function wanted() {
  const active = new Set(useLists.getState().lists.filter((l) => l.archivedAt == null).map((l) => l.id));
  // the demo's examples stay out of people's real calendars
  return wantedEvents(useTasks.getState().tasks.filter((t) => !isUntouchedSample(t)), active, Date.now());
}

/** False while this device might not have all the account's tasks yet: sending then could remove events that belong there. */
function settled(): boolean {
  if (!supabase) return true; // a copy without accounts: everything is on this device
  const user = useAuth.getState().session?.user.id;
  const s = useSync.getState();
  if (!user) return useUI.getState().demo;
  return s.userId === user && s.firstDone && s.lastSyncedAt != null && s.status === 'idle' && !s.conflict && !s.unsaved;
}

const lineFor = (t: { token: string; turn: number }): Line => ({
  token: t.token, fetch: (...a) => fetch(...a), stopped: () => !sameTurn(t.turn), wait: (ms) => new Promise((done) => setTimeout(done, ms)),
});

/** Runs one piece of work with Google, and says in words what went wrong. */
async function withGoogle(work: (line: Line) => Promise<void>): Promise<boolean> {
  const t = sendToken();
  if (!t) { set({ sendProblem: WHY.expired }); return false; }
  set({ sendBusy: true, sendProblem: null });
  try {
    await work(lineFor(t));
    return sameTurn(t.turn);
  } catch (e) {
    const why = e instanceof SendError ? e.why : 'failed';
    if (why === 'stopped' || !sameTurn(t.turn)) return false;
    if (why === 'expired') dropToken();
    // they deleted it over there: take that as a no, and don't make another
    if (why === 'gone') { set({ sending: false, calendarId: null, sentAs: '' }); useUI.setState({ googleCalendarId: '' }); }
    set({ sendProblem: WHY[why] });
    return false;
  } finally {
    if (sameTurn(t.turn)) set({ sendBusy: false });
  }
}

let again = false;
/** Sends what changed, if that needs no popup. */
export async function pushTasks(checked = false): Promise<void> {
  const { sending, calendarId, sendBusy } = useGoogleCalendar.getState();
  if (!sending || !calendarId || !canSend() || !settled()) return;
  if (sendBusy) { again = true; return; }
  const now = wanted();
  const as = signature(now);
  if (await withGoogle(async (line) => {
    if (!checked) await checkListed(line, calendarId);
    await sendTasks(line, calendarId, now);
  })) set({ sentAs: as });
  if (again) { again = false; soon(); }
}

/** Turns sending on. Only from a tap: Google asks for permission in a popup. */
export async function startSending(): Promise<void> {
  if (useGoogleCalendar.getState().sendBusy) return;
  set({ sendProblem: null });
  const no = await askToSend();
  if (no === 'stale') return;
  if (no) { set({ sendProblem: no === 'declined' ? 'Google didn’t give permission, so nothing was sent. To send your tasks, tick every box when Google asks.' : SAY[no] }); return; }
  const ok = await withGoogle(async (line) => {
    const id = await findOrMakeCalendar(line, [useGoogleCalendar.getState().calendarId, useUI.getState().googleCalendarId]);
    if (line.stopped()) throw new SendError('stopped');
    set({ sending: true, calendarId: id, sentAs: '' });
    useUI.setState({ googleCalendarId: id });
  });
  if (ok) await pushTasks(true); // just found or made
}

/** Stops sending. The calendar and what's on it stay in Google until they delete it. */
export const stopSending = () => set({ sending: false, sendProblem: null });

/** Deletes the app's calendar from their Google account, and everything on it. Only from a tap. */
export async function removeCalendar(): Promise<void> {
  const { calendarId: here, sendBusy } = useGoogleCalendar.getState();
  const calendarId = here ?? useUI.getState().googleCalendarId;
  if (!calendarId || sendBusy) return;
  const no = await askToSend();
  if (no === 'stale') return;
  if (no) { set({ sendProblem: SAY[no] }); return; }
  if (await withGoogle((line) => deleteCalendar(line, calendarId))) {
    set({ sending: false, calendarId: null, sentAs: '' });
    useUI.setState({ googleCalendarId: '' });
  }
}

/** Whether Google has everything that should be there. */
export const allSent = () => signature(wanted()) === useGoogleCalendar.getState().sentAs;

/** Whether something here hasn't reached Google yet. */
export function useWaiting(): boolean {
  const { sending, sentAs, sendBusy } = useGoogleCalendar();
  useTasks((s) => s.tasks);
  useLists((s) => s.lists);
  return sending && !sendBusy && signature(wanted()) !== sentAs;
}
export const waitingCount = () => wanted().length;

let timer: ReturnType<typeof setTimeout> | null = null;
function soon() {
  if (!useGoogleCalendar.getState().sending) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; if (signature(wanted()) !== useGoogleCalendar.getState().sentAs) void pushTasks(); }, 4000);
}
useTasks.subscribe((s, p) => { if (s.tasks !== p.tasks) soon(); });
useLists.subscribe((s, p) => { if (s.lists !== p.lists) soon(); });
useSync.subscribe((s, p) => { if (s.status !== p.status && s.status === 'idle') soon(); });
