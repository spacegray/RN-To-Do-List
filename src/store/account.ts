import { supabase } from '../lib/supabase';
import { PAGE, readAllById } from '../lib/pages';
import { buildExport, exportFile, type ExportData, type ExportFormat, type ExportNote } from '../lib/exportData';
import { rowToList, rowToNote, rowToTask, type LocalNote } from '../lib/sync';
import { saveFile } from '../lib/saveFile';
import { useAuth } from './auth';
import { tell } from './exporting';
import { useLists } from './lists';
import { enterDemo, savedOwner } from './device';
import { useTasks } from './tasks';
import { useNotes } from './notes';
import { useUI } from './ui';
import { emptyDevice, finishSync, forgetAccount, syncNow, unsentCount, useSync } from './sync';

/*
 * "Your data": download everything (Markdown, CSV or JSON) and delete the account with a 7-day grace period.
 * Signed in, the download comes from the account on the server, so it includes changes made on other devices.
 */

/** How much is in the account (for the delete sheet); null when it can't be read. */
export async function accountCounts(): Promise<{ lists: number; tasks: number; notes: number } | null> {
  if (!supabase) return null;
  const count = (t: 'lists' | 'tasks' | 'notes') =>
    supabase!.from(t).select('id', { count: 'exact', head: true }).is('deleted_at', null).then((r) => { if (r.error) throw r.error; return r.count ?? 0; });
  try {
    const [lists, tasks, notes] = await Promise.all([count('lists'), count('tasks'), count('notes')]);
    return { lists, tasks, notes };
  } catch { return null; }
}

const noteOut = (n: LocalNote): ExportNote => ({ title: n.title, body: n.body, format: n.format, form: n.form, folder: n.folder, photos: n.photos, calc: n.calc, locked: !!n.locked, reminder: n.reminder, pinned: n.pinned, createdAt: n.createdAt, changedAt: n.changedAt });

/** Everything to download: from the account when signed in, otherwise from this device. */
export async function gatherExport(): Promise<ExportData> {
  const session = useAuth.getState().session;
  if (supabase && session) {
    const db = supabase;
    // pages by id (after the last id seen), so a delete on another device mid-download can't make a row go missing
    const after = <Q extends { gt: (c: string, v: string) => Q }>(q: Q, id: string | null) => (id ? q.gt('id', id) : q);
    const [lists, tasks, notes, settings] = await Promise.all([
      readAllById((id) => after(db.from('lists').select('id, name, color, emoji, kind, position, sort_mode, archived_at, created_at, updated_at, deleted_at').is('deleted_at', null), id).order('id').limit(PAGE)),
      readAllById((id) => after(db.from('tasks').select('id, list_id, position, title, done, due_at, tag, priority, created_at, completed_at, updated_at, deleted_at').is('deleted_at', null), id).order('id').limit(PAGE)),
      readAllById((id) => after(db.from('notes').select('id, title, body, format, form, folder, photos, locked, calc, reminder_at, pinned, created_at, updated_at, deleted_at').is('deleted_at', null), id).order('id').limit(PAGE)),
      db.from('settings').select('prefs').limit(1).then((r) => { if (r.error) throw r.error; return r.data ?? []; }),
    ]);
    return buildExport({
      from: 'account',
      account: { email: session.user.email ?? '', name: useAuth.getState().profile?.display_name ?? null },
      settings: ((settings[0] as { prefs?: Record<string, unknown> } | undefined)?.prefs) ?? {},
      lists: lists.map((r) => rowToList(r as never).item),
      tasks: tasks.map((r) => rowToTask(r as never).item),
      notes: notes.map((r) => noteOut(rowToNote(r as never).item)),
    });
  }
  const ui = useUI.getState();
  return buildExport({
    from: 'device',
    account: null,
    settings: { theme: ui.theme, heroFill: ui.heroFill, heroDir: ui.heroDir, shelfLook: ui.shelfLook },
    lists: useLists.getState().lists,
    tasks: useTasks.getState().tasks,
    notes: useNotes.getState().notes.map((n) => noteOut(n as unknown as LocalNote)),
  });
}

/** Gives up after `ms`, so a network that never answers shows an error instead of "Preparing…" forever. */
function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((done, fail) => {
    const t = setTimeout(() => fail(new Error('timed out')), ms);
    p.then((v) => { clearTimeout(t); done(v); }, (e) => { clearTimeout(t); fail(e); });
  });
}

/** Saves the file (web) or opens the share sheet with its text (phones). */
export async function downloadData(format: ExportFormat): Promise<void> {
  const file = exportFile(await within(gatherExport(), 30_000), format);
  tell(file.name, await saveFile(file.name, file.type, file.text));
}

const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

// Other open tabs empty too: otherwise a tab still holding the old copy can write it back.
const tabs = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('daypad') : null;
tabs?.addEventListener('message', (e: MessageEvent) => {
  if (e.data !== 'clear-device') return;
  // a tab that was asleep can hear this late, when someone has already signed in again elsewhere: then only forget
  if (savedOwner() && savedOwner() !== useSync.getState().userId) forgetAccount();
  else emptyDevice();
});

/**
 * Signs out and empties this device. Anything not yet in the account is sent first; if that doesn't work, the person
 * is asked before it's lost (`anyway` skips that). The theme goes back to Playful too, unless `keepLook`: switching
 * accounts on the landing shouldn't change the page under someone's hands. An account's saved theme still comes with it.
 */
export async function leaveAccount(anyway = false, keepLook = false): Promise<boolean> {
  const { session, signOut } = useAuth.getState();
  if (!session) return false;
  useAuth.setState({ busy: true, error: '' });
  // still being asked about demo things, or someone else's: they aren't this account's to clear
  const mine = useSync.getState().userId === session.user.id;
  const left = mine && !anyway ? await finishSync() : 0;
  if (left > 0) {
    useSync.setState({ unsaved: { count: left, why: 'signout' } });
    useAuth.setState({ busy: false, sheet: 'unsaved' });
    return false;
  }
  await signOut();
  if (mine) {
    const { look } = useUI.getState();
    emptyDevice();
    if (keepLook) useUI.setState({ look });
    tabs?.postMessage('clear-device');
  }
  useUI.getState().showToast({ message: mine ? 'Signed out. Nothing is left on this device.' : 'Signed out.' });
  return true;
}

/** "Try it as a demo user" on the landing. False if the last account left changes here that were never saved. */
export function startDemo(anyway = false): boolean {
  if (useSync.getState().userId) {
    const count = unsentCount();
    if (count > 0 && !anyway) {
      useSync.setState({ unsaved: { count, why: 'demo' } });
      useAuth.setState({ sheet: 'unsaved', error: '' });
      return false;
    }
    emptyDevice();
  }
  useSync.setState({ unsaved: null });
  enterDemo();
  return true;
}

/** Schedules the account for deletion in 7 days, signs out, and empties this device. */
export async function requestDeletion(): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc('request_account_deletion');
  if (error) { useAuth.setState({ error: "Couldn't schedule the deletion. Check your connection and try again." }); return false; }
  const when = data ? Date.parse(data as string) : Date.now() + 7 * 86_400_000;
  await useAuth.getState().signOut();
  emptyDevice();
  tabs?.postMessage('clear-device');
  useUI.getState().showToast({ message: `Your account will be erased after ${day(when)}. Sign back in before then to keep it.` });
  return true;
}

/** "Keep my account": cancels the deletion and starts syncing again. */
export async function cancelDeletion(): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.rpc('cancel_account_deletion');
  if (error) { useAuth.setState({ error: "Couldn't keep your account. Check your connection and try again." }); return false; }
  useAuth.setState((s) => ({ profile: s.profile ? { ...s.profile, deletion_requested_at: null } : s.profile, sheet: 'account', error: '' }));
  useUI.getState().showToast({ message: 'Your account is staying. Welcome back.' });
  void syncNow();
  return true;
}

/** The date an account marked for deletion becomes due (the nightly job erases it on its first run after). */
export const erasedOn = (requestedAt: string) => day(Date.parse(requestedAt) + 7 * 86_400_000);
