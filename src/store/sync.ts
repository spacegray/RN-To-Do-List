import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { flushPersisted, persisted } from './persist';
import { clearDevice, clearedStamp, ownLists, savedOwner } from './device';
import { isDeletionPending, useAuth } from './auth';
import { useTasks, type Task } from './tasks';
import { useNotes, type Note } from './notes';
import { useCalc } from './calc';
import { useDrafts } from './drafts';
import { uuid } from './storage';
import { tidyLists, useLists } from './lists';
import { useUI, selectLanding } from './ui';
import { supabase } from '../lib/supabase';
import { safeMerge } from '../lib/persistence';
import { scheduleReminder } from '../lib/reminders';
import type { Database, Json } from '../lib/database.types';
import {
  applyPull, classifyFailure, dropUntouchedSamples, isRefusedRow, isTakenId, isUntouchedSample, claimFor, keepListDevice, keepNoteDevice, keepTaskDevice,
  afterRow, listToRow, markSent, fillNote, noteToRow, planPush, rekeyForNewAccount, rekeyUnsent, foldCarriedLists, retryDelay, rowToList, rowToNote, rowToTask, taskToRow,
  type Incoming, type LocalNote, type LocalTask, type Sent,
} from '../lib/sync';
import { foldStarter, type TaskList } from '../lib/lists';

/*
 * Background sync between this device's stores and the signed-in account. The device stays the source the app reads
 * from; this copies changes up and pulls changes made elsewhere. Rules live in lib/sync.ts (unit-tested).
 */

export type SyncStatus = 'idle' | 'syncing' | 'pending' | 'offline' | 'error';
const EPOCH = '1970-01-01T00:00:00.000Z';
const BATCH = 100;
const PAGE = 500;
const OVERLAP_MS = 5_000;
const SETTLE_MS = 60_000;
const DEBOUNCE_MS = 3_000;
const EVERY_MS = 30_000;

/** Settings that follow you between devices. */
const PREF_KEYS = ['theme', 'minimal', 'look', 'ledgerFill', 'heroFill', 'heroDir', 'heroCustom', 'seenTour', 'seenColorTip', 'shelfLook', 'googleCalendarId'] as const;
type Prefs = Pick<ReturnType<typeof useUI.getState>, (typeof PREF_KEYS)[number]>;
const pickPrefs = (): Prefs => {
  const s = useUI.getState();
  return Object.fromEntries(PREF_KEYS.map((k) => [k, s[k]])) as Prefs;
};

type SyncState = {
  /** the account the things on this device belong to; null when it's empty or holds demo things */
  userId: string | null;
  /** the first round with this account finished (so a retry after a failed first round still treats it as first) */
  firstDone: boolean;
  sent: Record<Table, Sent>;
  cursor: Record<Table, string>;
  /** the id of the last row pulled at the cursor time, and when it was pulled (to resume exactly after it) */
  after: Record<Table, { id: string; at: number } | null>;
  settingsChangedAt: number;
  settingsSentAt: number;
  // not saved
  status: SyncStatus;
  lastSyncedAt: number | null;
  failures: number;
  /** things written in the demo, waiting for "add them" or "leave them out" */
  conflict: { lists: number; tasks: number; notes: number } | null;
  /** changes that never reached their account, and what the person was doing when that mattered */
  unsaved: { count: number; why: 'signout' | 'demo' | 'other' } | null;
};

type Table = 'lists' | 'tasks' | 'notes';
const fresh: Pick<SyncState, 'userId' | 'firstDone' | 'sent' | 'cursor' | 'after' | 'settingsSentAt'> = {
  userId: null, firstDone: false, sent: { lists: {}, tasks: {}, notes: {} }, cursor: { lists: EPOCH, tasks: EPOCH, notes: EPOCH },
  after: { lists: null, tasks: null, notes: null }, settingsSentAt: 0,
};

export const useSync = create<SyncState>()(
  persist(
    (): SyncState => ({
      ...fresh,
      settingsChangedAt: 0,
      status: 'idle',
      lastSyncedAt: null,
      failures: 0,
      conflict: null,
      unsaved: null,
    }),
    persisted('sync', {
      version: 5,
      partialize: ({ userId, firstDone, sent, cursor, after, settingsChangedAt, settingsSentAt }) =>
        ({ userId, firstDone, sent, cursor, after, settingsChangedAt, settingsSentAt }),
      // v2: lists sync too (their sent records and cursor start empty, so every list is pulled once)
      // v3: pulls could skip rows saved at the same moment as a page boundary; start the cursors over so anything
      //     missed comes down once (pulling a row already here changes nothing)
      // v4: firstDone; devices that already synced have finished their first round
      // v5: photos in notes; pull the notes again, in case an older version of the app left some out
      migrate: (saved, from) => {
        const v = (saved ?? {}) as Partial<Pick<SyncState, 'userId' | 'firstDone' | 'sent' | 'cursor' | 'after' | 'settingsChangedAt' | 'settingsSentAt'>>;
        return {
          userId: v.userId ?? null,
          firstDone: v.firstDone ?? v.userId != null,
          sent: { lists: v.sent?.lists ?? {}, tasks: v.sent?.tasks ?? {}, notes: v.sent?.notes ?? {} },
          cursor: from < 3 ? { lists: EPOCH, tasks: EPOCH, notes: EPOCH } : { lists: v.cursor?.lists ?? EPOCH, tasks: v.cursor?.tasks ?? EPOCH, notes: from < 5 ? EPOCH : v.cursor?.notes ?? EPOCH },
          after: from < 3 ? { lists: null, tasks: null, notes: null } : { lists: v.after?.lists ?? null, tasks: v.after?.tasks ?? null, notes: from < 5 ? null : v.after?.notes ?? null },
          settingsChangedAt: v.settingsChangedAt ?? 0,
          settingsSentAt: v.settingsSentAt ?? 0,
        };
      },
    }),
  ),
);

/** Shows a toast, waiting until the landing page is closed so it isn't hidden behind it. */
function toast(message: string, action?: { label: string; run: () => void }) {
  const show = () => useUI.getState().showToast({ message, action });
  if (!selectLanding(useUI.getState())) return show();
  const off = useUI.subscribe((st) => { if (!selectLanding(st)) { off(); setTimeout(show, 600); } });
}
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** What someone wrote in the demo (the examples it starts with don't count). */
const written = () => ({
  lists: ownLists().length,
  tasks: useTasks.getState().tasks.filter((t) => !isUntouchedSample(t)).length,
  notes: useNotes.getState().notes.filter((n) => !isUntouchedSample(n)).length,
});
const things = () => ({ lists: useLists.getState().lists, tasks: useTasks.getState().tasks, notes: useNotes.getState().notes });

/** Changes here that the account doesn't have yet. */
export function unsentCount(): number {
  const { sent } = useSync.getState();
  const { lists, tasks, notes } = things();
  return [planPush(lists, sent.lists), planPush(tasks, sent.tasks), planPush(notes, sent.notes)]
    .reduce((n, p) => n + p.upserts.length + p.deletes.length, 0);
}

let cleared = clearedStamp();

/** The device was emptied: forget the account with it. */
export function emptyDevice() {
  // first the records of what was sent, so nothing that disappears can look like something the person deleted
  forgetAccount();
  clearDevice();
  useSync.setState({ settingsChangedAt: 0, settingsSentAt: 0 });
  cleared = clearedStamp();
  flushPersisted();
}

/** Starts this device off as `userId`'s. The demo's examples never go into an account. */
function take(userId: string) {
  useTasks.setState((s) => ({ tasks: dropUntouchedSamples(s.tasks, true) }));
  useNotes.setState((s) => ({ notes: dropUntouchedSamples(s.notes, true) }));
  useSync.setState({ ...fresh, userId, settingsChangedAt: 0, conflict: null, unsaved: null });
  useUI.setState({ demo: false });
  flushPersisted(); // other tabs look at this before touching anything
}

/** Another tab set the device up for this account: go along with it. Everything is pulled again before anything is sent. */
function join(userId: string) {
  useSync.setState({ ...fresh, userId, firstDone: true, conflict: null, unsaved: null });
  useUI.setState({ demo: false });
}

const ask = (p: Pick<Partial<SyncState>, 'conflict' | 'unsaved'>) => { useSync.setState({ ...p, status: 'idle' }); useAuth.setState({ sheet: p.unsaved ? 'unsaved' : 'account', error: '' }); };

/** Makes sure what's on this device belongs to `userId`. False while a question about it is open. */
function claim(userId: string): boolean {
  if (clearedStamp() !== cleared) {
    // another tab emptied the device while this one wasn't looking: what this tab remembers sending is out of date
    cleared = clearedStamp();
    useSync.setState({ ...fresh });
  }
  const { userId: owner, conflict, unsaved } = useSync.getState();
  const w = written();
  const what = claimFor(userId, { owner, savedOwner: savedOwner(), unsent: owner ? unsentCount() : 0, written: w.lists + w.tasks + w.notes });
  if (what === 'mine') return true;
  if (what === 'joined') { join(userId); return true; }
  if ((what === 'offer' && conflict) || (what === 'unsaved' && unsaved)) return false; // already asked
  if (what === 'offer') { ask({ conflict: w }); return false; }
  if (what === 'unsaved') { ask({ unsaved: { count: unsentCount(), why: 'other' } }); return false; }
  if (what === 'clear') emptyDevice();
  take(userId);
  return true;
}

// ---- One round: pull, then push --------------------------------------------------------------------------------

/** Pulls rows changed since the last pull; returns how many live (not deleted) rows arrived. */
const COLS: Record<Table, string> = {
  lists: 'id, name, color, emoji, kind, position, sort_mode, archived_at, created_at, updated_at, deleted_at, server_updated_at',
  tasks: 'id, list_id, position, title, done, due_at, tag, priority, created_at, completed_at, updated_at, deleted_at, server_updated_at',
  notes: 'id, title, body, format, form, folder, photos, locked, calc, reminder_at, pinned, created_at, updated_at, deleted_at, server_updated_at',
};

/** Thrown when the signed-in account changes while a round is running: stop without applying anything else. */
class AccountChanged extends Error {}
const stillSignedIn = (userId: string) => { if (useAuth.getState().session?.user.id !== userId) throw new AccountChanged(); };

async function pullTable(table: Table, userId: string): Promise<{ live: number; added: number }> {
  const { cursor, after } = useSync.getState();
  // Recent rows may still be committing with slightly earlier times, so re-read a few seconds back. Once the last row
  // seen is a minute old, that can't happen any more: resume exactly after it instead of re-reading the same rows.
  const mark = after[table];
  const settled = !!mark && mark.at - Date.parse(cursor[table]) > SETTLE_MS;
  let since = new Date(Math.max(0, Date.parse(cursor[table]) - OVERLAP_MS)).toISOString();
  let last: { ts: string; id: string } | null = settled ? { ts: cursor[table], id: mark!.id } : null;
  let live = 0;
  let added = 0;
  for (;;) {
    // first page: everything changed since the cursor; then strictly after the last row seen (time, then id)
    const base = supabase!.from(table).select(COLS[table]);
    const { data, error } = await (last ? base.or(afterRow(last.ts, last.id)) : base.gt('server_updated_at', since))
      .order('server_updated_at').order('id').limit(PAGE);
    stillSignedIn(userId);
    if (error) throw error;
    const rows = (data ?? []) as unknown as ({ server_updated_at: string; deleted_at: string | null } & Record<string, unknown>)[];
    if (!rows.length) break;
    live += rows.filter((r) => r.deleted_at == null).length;
    const sent = useSync.getState().sent;

    // apply synchronously against the current local state, so an edit made while waiting isn't lost
    if (table === 'lists') {
      const incoming = rows.map((r) => rowToList(r as never));
      const r = applyPull(useLists.getState().lists, incoming, sent.lists, keepListDevice);
      if (r.items !== useLists.getState().lists) useLists.setState({ lists: r.items as TaskList[] });
      useSync.setState((s) => ({ sent: { ...s.sent, lists: r.sent } }));
      added += r.added.length;
    } else if (table === 'tasks') {
      const incoming = rows.map((r) => rowToTask(r as never)) as Incoming<LocalTask>[];
      const r = applyPull(useTasks.getState().tasks as LocalTask[], incoming, sent.tasks, keepTaskDevice);
      if (r.items !== useTasks.getState().tasks) useTasks.setState({ tasks: r.items as Task[] });
      useSync.setState((s) => ({ sent: { ...s.sent, tasks: r.sent } }));
      added += r.added.length;
      ringLater([...r.added, ...r.changed].filter((t) => t.due && !t.done && !t.fired && !t.notifId)
        .map((t) => ({ id: t.id, kind: 'task' as const, title: 'Task due', body: t.title, at: t.due! })));
    } else {
      const incoming = rows.map((r) => rowToNote(r as never)) as Incoming<LocalNote>[];
      const r = applyPull(useNotes.getState().notes as LocalNote[], incoming, sent.notes, keepNoteDevice, fillNote);
      if (r.items !== useNotes.getState().notes) useNotes.setState({ notes: r.items as Note[] });
      useSync.setState((s) => ({ sent: { ...s.sent, notes: r.sent } }));
      added += r.added.length;
      ringLater([...r.added, ...r.changed].filter((n) => n.reminder && !n.fired && !n.notifId)
        .map((n) => ({ id: n.id, kind: 'note' as const, title: n.title || 'Note reminder', body: n.body.slice(0, 120), at: n.reminder! })));
    }

    since = rows[rows.length - 1].server_updated_at;
    last = { ts: since, id: rows[rows.length - 1].id as string };
    const seen = { id: last.id, at: Date.now() };
    useSync.setState((s) => ({ cursor: { ...s.cursor, [table]: since }, after: { ...s.after, [table]: seen } }));
    if (rows.length < PAGE) break;
  }
  return { live, added };
}

/** Phones schedule system notifications for reminders that arrived from another device (the web rings while open). */
function ringLater(items: { id: string; kind: 'task' | 'note'; title: string; body: string; at: number }[]) {
  if (Platform.OS === 'web') return;
  for (const it of items) {
    if (it.at <= Date.now()) continue;
    void scheduleReminder({ title: it.title, body: it.body, at: it.at }).then((notifId) => {
      if (!notifId) return;
      if (it.kind === 'task') useTasks.setState((s) => ({ tasks: s.tasks.map((t) => (t.id === it.id ? { ...t, notifId } : t)) }));
      else useNotes.setState((s) => ({ notes: s.notes.map((n) => (n.id === it.id ? { ...n, notifId } : n)) }));
    });
  }
}

/** The generated types only know the calc and format columns as JSON. */
type NoteInsert = Database['public']['Tables']['notes']['Insert'];

async function pushTable(table: Table, userId: string) {
  const items = (table === 'lists' ? useLists.getState().lists : table === 'tasks' ? useTasks.getState().tasks : useNotes.getState().notes) as
    (TaskList | LocalTask | LocalNote)[];
  const { upserts, deletes } = planPush(items, useSync.getState().sent[table]);
  const db = supabase!;
  const save = async (chunk: (TaskList | LocalTask | LocalNote)[], how: 'upsert' | 'insert') => {
    const { error } = table === 'lists'
      ? await db.from('lists')[how]((chunk as TaskList[]).map((l) => listToRow(l, userId)))
      : table === 'tasks'
        ? await db.from('tasks')[how]((chunk as LocalTask[]).map((t) => taskToRow(t, userId)))
        : await db.from('notes')[how]((chunk as LocalNote[]).map((n) => noteToRow(n, userId) as unknown as NoteInsert));
    stillSignedIn(userId);
    return error;
  };
  const done = (chunk: (TaskList | LocalTask | LocalNote)[]) => useSync.setState((s) => ({ sent: { ...s.sent, [table]: markSent(s.sent[table], chunk, []) } }));
  for (let i = 0; i < upserts.length; i += BATCH) {
    const chunk = upserts.slice(i, i + BATCH);
    const error = await save(chunk, 'upsert');
    if (!error) { done(chunk); continue; }
    if (!isRefusedRow(error)) throw error;
    // One of these may be someone else's, left here by an older version of the app. Try them one at a time; an ID the
    // database already has but won't show this account is certainly another account's, and safe there, so it goes.
    const theirs = new Set<string>();
    for (const item of chunk) {
      const e = await save([item], 'upsert');
      if (!e) { done([item]); continue; }
      const again = isRefusedRow(e) ? await save([item], 'insert') : e;
      if (!again) done([item]);
      else if (isTakenId(again)) theirs.add(item.id);
      else throw again;
    }
    const rest = <T extends { id: string }>(items: T[]) => items.filter((x) => !theirs.has(x.id));
    if (!theirs.size) continue;
    if (table === 'lists') { useLists.setState((s) => ({ lists: rest(s.lists) })); tidyLists(); }
    else if (table === 'tasks') useTasks.setState((s) => ({ tasks: rest(s.tasks) }));
    else useNotes.setState((s) => ({ notes: rest(s.notes) }));
  }
  for (let i = 0; i < deletes.length; i += BATCH) {
    const chunk = deletes.slice(i, i + BATCH);
    const now = new Date().toISOString();
    const { error } = await supabase!.from(table).update({ deleted_at: now, updated_at: now }).in('id', chunk);
    stillSignedIn(userId);
    if (error) throw error;
    useSync.setState((s) => ({ sent: { ...s.sent, [table]: markSent(s.sent[table], [], chunk) } }));
  }
}

let applyingPrefs = false;

async function syncSettings(userId: string) {
  const { data, error } = await supabase!.from('settings').select('prefs, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  const remote = (data?.prefs ?? {}) as Partial<Prefs>;
  const remoteAt = data ? Date.parse(data.updated_at) : 0;
  const { settingsChangedAt, settingsSentAt } = useSync.getState();
  const remoteEmpty = Object.keys(remote).length === 0;

  if (!remoteEmpty && remoteAt > settingsChangedAt && remoteAt > settingsSentAt) {
    // newer settings from another device; values of the wrong type are ignored
    applyingPrefs = true;
    useUI.setState(safeMerge(remote, pickPrefs()));
    applyingPrefs = false;
    useSync.setState({ settingsChangedAt: remoteAt, settingsSentAt: remoteAt });
    return;
  }
  if (remoteEmpty || settingsChangedAt > settingsSentAt) {
    // never older than the server's copy: the database ignores writes stamped before what it has (the settings row
    // made at sign-up is newer than anything changed on this device before signing in)
    const at = Math.max(settingsChangedAt || Date.now(), remoteAt + 1);
    const row = { user_id: userId, prefs: pickPrefs() as unknown as NonNullable<Json>, updated_at: new Date(at).toISOString() };
    const res = await supabase!.from('settings').upsert(row);
    if (res.error) throw res.error;
    useSync.setState({ settingsSentAt: at, settingsChangedAt: at });
  }
}

// ---- Running it --------------------------------------------------------------------------------------------------

type Persisted = { persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void } };

/** Sync must not start before the saved tasks, notes, settings and sync records have loaded from storage. */
function whenLoaded(): Promise<void> {
  const stores: Persisted[] = [useLists, useTasks, useNotes, useCalc, useDrafts, useUI, useSync];
  return Promise.all(stores.map((st) => (st.persist.hasHydrated()
    ? Promise.resolve()
    : new Promise<void>((done) => { const off = st.persist.onFinishHydration(() => { off(); done(); }); })))).then(() => {});
}

let running = false;
let again = false;
let debounce: ReturnType<typeof setTimeout> | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;

export async function syncNow(): Promise<void> {
  const session = useAuth.getState().session;
  if (!supabase || !session) return;
  if (running) { again = true; return; }
  running = true;
  await whenLoaded();
  // two tabs hear about a sign-in at once: the one being used goes first, and the others follow what it did
  if (useSync.getState().userId !== session.user.id && Platform.OS === 'web' && !document.hasFocus()) await new Promise((done) => setTimeout(done, 1200));
  if (useAuth.getState().session?.user.id !== session.user.id) { running = false; if (again) { again = false; schedule(); } return; }
  if (!claim(session.user.id)) { running = false; return; }
  // the account is set to be deleted: don't sync until they keep it (or the deletion goes ahead)
  if (await isDeletionPending(session.user.id).catch(() => false)) { useSync.setState({ status: 'idle' }); running = false; return; }
  if (retry) { clearTimeout(retry); retry = null; }
  useSync.setState({ status: 'syncing' });
  const userId = session.user.id;

  try {
    const first = !useSync.getState().firstDone;

    const l = await pullTable('lists', userId);
    const t = await pullTable('tasks', userId);
    const n = await pullTable('notes', userId);

    // a device's own untouched "Tasks" list folds into the account's first list instead of making a second one
    const fold = foldStarter(useLists.getState().lists, useTasks.getState().tasks, useSync.getState().sent.lists);
    if (fold) {
      useLists.setState((s) => ({ lists: fold.lists, currentId: s.currentId === fold.from ? fold.to : s.currentId }));
      useTasks.setState({ tasks: fold.tasks as Task[] });
    }
    tidyLists();

    let moved = { tasks: 0, notes: 0 };
    if (first) {
      const accountHad = t.live + n.live > 0 || l.live > 1;
      useTasks.setState((s) => ({ tasks: dropUntouchedSamples(s.tasks, accountHad) }));
      useNotes.setState((s) => ({ notes: dropUntouchedSamples(s.notes, accountHad) }));
      moved = {
        tasks: planPush(useTasks.getState().tasks, useSync.getState().sent.tasks).upserts.length,
        notes: planPush(useNotes.getState().notes, useSync.getState().sent.notes).upserts.length,
      };
      // anything here the account doesn't have yet gets new IDs, in case another account used this device before
      const r = rekeyUnsent(useLists.getState().lists, useTasks.getState().tasks, useNotes.getState().notes, useSync.getState().sent, uuid);
      // ...and a carried-over list with nothing of this person's own merges into the account's list of that name
      const f = foldCarriedLists(r.lists, r.tasks, r.listIds.values(), useSync.getState().sent.lists, isUntouchedSample);
      if (r.listIds.size) {
        useLists.setState((st) => {
          const id = r.listIds.get(st.currentId) ?? st.currentId;
          return { lists: f.lists, currentId: f.moved.get(id) ?? id };
        });
      }
      useTasks.setState({ tasks: f.tasks });
      if (r.noteIds.size) {
        useNotes.setState((st) => ({ notes: r.notes, editingId: st.editingId ? r.noteIds.get(st.editingId) ?? st.editingId : st.editingId }));
      }
    }
    await pushTable('lists', userId);
    await pushTable('tasks', userId);
    await pushTable('notes', userId);
    await syncSettings(userId);
    stillSignedIn(userId);

    useSync.setState({ status: 'idle', lastSyncedAt: Date.now(), failures: 0, firstDone: true });
    if (first && (t.added + n.added > 0)) toast(`Brought in ${plural(t.added, 'task')} and ${plural(n.added, 'note')} from your account.`);
    else if (first && moved.tasks + moved.notes > 0) toast(`Moved ${[moved.tasks && plural(moved.tasks, 'task'), moved.notes && plural(moved.notes, 'note')].filter(Boolean).join(' and ')} into your account.`);
  } catch (e) {
    // signed out or switched accounts mid-round: the new session starts its own round
    if (e instanceof AccountChanged) { useSync.setState({ status: 'idle' }); return; }
    const failures = useSync.getState().failures + 1;
    useSync.setState({ status: classifyFailure(e), failures });
    retry = setTimeout(() => { void syncNow(); }, retryDelay(failures));
  } finally {
    running = false;
    if (again) { again = false; schedule(); }
  }
}

/** Sync a few seconds after the last change. */
function schedule() {
  if (!useAuth.getState().session) return;
  if (useSync.getState().status !== 'syncing') useSync.setState({ status: 'pending' });
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => { debounce = null; void syncNow(); }, DEBOUNCE_MS);
}

/** Forget which account this device synced with (after deleting the account), so a new one starts cleanly. */
export function forgetAccount() {
  useSync.setState({ ...fresh, conflict: null, unsaved: null, status: 'idle', failures: 0, lastSyncedAt: null });
}

/** "Add them" or "Leave them out", for what was written in the demo before signing in. */
export function resolveConflict(choice: 'add' | 'leave') {
  const userId = useAuth.getState().session?.user.id;
  if (!userId) return;
  if (choice === 'add') take(userId);
  else {
    const { lists, tasks, notes } = things();
    const mine = { lists: ownLists().map((l) => l.id), tasks: dropUntouchedSamples(tasks, true), notes: dropUntouchedSamples(notes, true) };
    const listIds = new Set([...mine.lists, ...mine.tasks.map((t) => t.listId)]);
    const copy = rekeyForNewAccount(lists.filter((l) => listIds.has(l.id)), mine.tasks, mine.notes, uuid);
    emptyDevice();
    take(userId);
    toast('Left the demo behind.', {
      label: 'Undo',
      run: () => {
        if (useAuth.getState().session?.user.id !== userId) return;
        useLists.setState((s) => ({ lists: [...s.lists, ...copy.lists] }));
        useTasks.setState((s) => ({ tasks: [...copy.tasks, ...s.tasks] }));
        useNotes.setState((s) => ({ notes: [...copy.notes, ...s.notes] }));
      },
    });
  }
  useAuth.setState({ sheet: 'closed' });
  void syncNow();
}

/** Someone else signed in and chose to erase the last account's unsaved changes. */
export function takeOver() {
  const userId = useAuth.getState().session?.user.id;
  if (!userId) return;
  emptyDevice();
  take(userId);
  useAuth.setState({ sheet: 'closed' });
  void syncNow();
}

/** Tries to get everything here into the account; returns how many changes are still missing from it. */
export async function finishSync(ms = 8000): Promise<number> {
  const until = Date.now() + ms;
  while (unsentCount() > 0 && Date.now() < until) {
    await Promise.race([syncNow(), new Promise((done) => setTimeout(done, until - Date.now()))]);
    const { status } = useSync.getState();
    if (!running && (status === 'offline' || status === 'error')) break;
    await new Promise((done) => setTimeout(done, 150));
  }
  return unsentCount();
}

// ---- Wiring ------------------------------------------------------------------------------------------------------

if (supabase) {
  // local edits → sync soon
  useLists.subscribe((s, p) => { if (s.lists !== p.lists) schedule(); });
  useTasks.subscribe((s, p) => { if (s.tasks !== p.tasks) schedule(); });
  useNotes.subscribe((s, p) => { if (s.notes !== p.notes) schedule(); });
  // loading saved settings at startup isn't a change; only edits after that are
  let prefs = JSON.stringify(pickPrefs());
  const baseline = () => { prefs = JSON.stringify(pickPrefs()); };
  if (useUI.persist.hasHydrated()) baseline(); else useUI.persist.onFinishHydration(baseline);
  useUI.subscribe(() => {
    if (!useUI.persist.hasHydrated()) return;
    const next = JSON.stringify(pickPrefs());
    if (next === prefs) return;
    prefs = next;
    if (applyingPrefs) return;
    useSync.setState({ settingsChangedAt: Date.now() });
    schedule();
  });

  // sign-in starts it; without an account or the demo, the landing covers the app
  useAuth.subscribe((s, p) => {
    const was = p.session?.user.id;
    const now = s.session?.user.id;
    if (now && now !== was) void syncNow();
    if (!now && was) {
      if (debounce) clearTimeout(debounce);
      if (retry) clearTimeout(retry);
      useSync.setState({ status: 'idle', conflict: null, unsaved: null, failures: 0 });
    }
    const out = s.ready && !now && !s.resting;
    if (out && (was || !p.ready || p.resting)) {
      void whenLoaded().then(() => {
        const st = useAuth.getState();
        if (st.session || st.resting || (!was && useUI.getState().demo)) return;
        useUI.getState().lock();
        useNotes.setState({ editingId: null });
        if (was) useAuth.setState({ sheet: 'closed' });
      });
    }
  });

  setInterval(() => { if (useAuth.getState().session && (Platform.OS !== 'web' || document.visibilityState === 'visible')) void syncNow(); }, EVERY_MS);

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    // another tab settled the question about this device: drop it here and follow along
    window.addEventListener('storage', (e) => {
      const { conflict, unsaved } = useSync.getState();
      const userId = useAuth.getState().session?.user.id;
      if (e.key !== 'daypad.sync' || !userId || !(conflict || unsaved?.why === 'other') || savedOwner() !== userId) return;
      join(userId);
      useAuth.setState({ sheet: 'closed' });
      schedule();
    });
    window.addEventListener('online', () => { void syncNow(); });
    window.addEventListener('offline', () => { if (useAuth.getState().session) useSync.setState({ status: 'offline' }); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void syncNow(); });
  } else {
    AppState.addEventListener('change', (st) => { if (st === 'active') void syncNow(); });
  }
}
