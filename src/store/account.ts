import { Platform, Share } from 'react-native';
import { supabase } from '../lib/supabase';
import { PAGE, readAllById } from '../lib/pages';
import { buildExport, exportFile, type ExportData, type ExportFormat, type ExportNote } from '../lib/exportData';
import { rowToList, rowToNote, rowToTask, type LocalNote } from '../lib/sync';
import { useAuth } from './auth';
import { useLists, resetLists } from './lists';
import { useTasks } from './tasks';
import { useNotes } from './notes';
import { useUI } from './ui';
import { forgetAccount, syncNow } from './sync';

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

const noteOut = (n: LocalNote): ExportNote => ({ title: n.title, body: n.body, format: n.format, calc: n.calc, reminder: n.reminder, pinned: n.pinned, createdAt: n.createdAt, changedAt: n.changedAt });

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
      readAllById((id) => after(db.from('notes').select('id, title, body, format, calc, reminder_at, pinned, created_at, updated_at, deleted_at').is('deleted_at', null), id).order('id').limit(PAGE)),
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
export async function downloadData(format: ExportFormat): Promise<string> {
  const file = exportFile(await within(gatherExport(), 30_000), format);
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([file.text], { type: `${file.type};charset=utf-8` }));
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else {
    await Share.share({ title: file.name, message: file.text });
  }
  return file.name;
}

const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/** Clears every list, task and note on this device (after deleting the account, if asked). */
function clearDevice() {
  resetLists();
  useTasks.setState({ tasks: [], lastDeleted: null, lastBatch: null });
  useNotes.setState({ notes: [] });
}

// Other open tabs of the app clear too: otherwise a tab still holding the old copy can write it back.
const tabs = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('daypad') : null;
tabs?.addEventListener('message', (e: MessageEvent) => {
  if (e.data === 'clear-device') { forgetAccount(); clearDevice(); }
  if (e.data === 'forget-account') forgetAccount();
});

/** Schedules the account for deletion in 7 days, signs out, and optionally clears this device. */
export async function requestDeletion(alsoClearDevice: boolean): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc('request_account_deletion');
  if (error) { useAuth.setState({ error: "Couldn't schedule the deletion. Check your connection and try again." }); return false; }
  const when = data ? Date.parse(data as string) : Date.now() + 7 * 86_400_000;
  await useAuth.getState().signOut();
  forgetAccount();
  if (alsoClearDevice) clearDevice();
  tabs?.postMessage(alsoClearDevice ? 'clear-device' : 'forget-account');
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
