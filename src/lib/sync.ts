/*
 * Sync rules as pure functions (no React Native imports, so they run under `node --test`).
 * src/store/sync.ts wires them to Supabase and the local stores.
 *
 * Every synced item carries `changedAt` (ms): the time of its last change that should sync. The newest change wins.
 * `Sent` remembers, per item, the `changedAt` the server is known to have. An item is due to be sent when it's newer
 * than that, and is due to be sent as deleted when it was sent before but is gone locally.
 */

import { isColor, isKind, isSortMode, type TaskList } from './lists.ts';
import { formatToSend, readFormat, type NoteFormat } from './noteFormat.ts';
import { readForm, type NoteForm } from './noteForm.ts';
import { readFolder } from './folders.ts';
import { readLocked, type Locked } from './noteLock.ts';
import { readPhotos, type Photo } from './photos.ts';

export type Sent = Record<string, number>;

/** Shortens text without cutting an emoji (or any character outside the basic plane) in half: half an emoji is
 *  invalid text to the database, and one bad row fails its whole batch. */
export const clip = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max).replace(/[\uD800-\uDBFF]$/, ''));
export type Syncable = { id: string; changedAt: number; createdAt: number };

// ---- IDs ---------------------------------------------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (id: string) => UUID.test(id);

/**
 * A UUID worked out from an old short ID, always the same for the same input: two open tabs (or a retried upgrade)
 * turn the same old ID into the same new one, so nothing is duplicated. 128 bits from four FNV-1a hashes.
 */
export function stableUuid(oldId: string): string {
  const words = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b].map((seed) => {
    let h = seed >>> 0;
    for (const ch of `daypad:${oldId}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  });
  const hex = words.join('');
  // version 8 ("custom") and the standard variant bits, so it's a valid UUID
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Gives every item a UUID (the database's ID format), keeping ones that already are. */
export function withUuids<T extends { id: string }>(items: T[], makeId: (oldId: string) => string = stableUuid): T[] {
  return items.map((it) => (isUuid(it.id) ? it : { ...it, id: makeId(it.id) }));
}

// ---- Sending -----------------------------------------------------------------------------------------------------

/** What to send: items newer than what the server has, and IDs that were sent before but are gone locally. */
export function planPush<T extends Syncable>(items: T[], sent: Sent): { upserts: T[]; deletes: string[] } {
  const here = new Set(items.map((i) => i.id));
  return {
    upserts: items.filter((i) => !(i.id in sent) || i.changedAt > sent[i.id]),
    deletes: Object.keys(sent).filter((id) => !here.has(id)),
  };
}

/** After a successful send: the server now has these versions; deleted IDs no longer need tracking. */
export function markSent(sent: Sent, upserts: Syncable[], deletes: string[]): Sent {
  const next = { ...sent };
  for (const u of upserts) next[u.id] = Math.max(next[u.id] ?? 0, u.changedAt);
  for (const id of deletes) delete next[id];
  return next;
}

// ---- Receiving ---------------------------------------------------------------------------------------------------

export type Incoming<T> = { item: T; deleted: boolean };

/**
 * Applies pulled rows to the local items. A row wins only if it's newer than the local copy (a tie confirms the local
 * copy is on the server). `keepDevice` carries over the fields that belong to this device (reminder IDs and such).
 */
export function applyPull<T extends Syncable>(
  local: T[],
  incoming: Incoming<T>[],
  sent: Sent,
  keepDevice: (remote: T, local: T | undefined) => T,
  /** the same version, but the local copy was saved by an app that didn't know about something in it: the fuller copy */
  fill?: (remote: T, local: T) => T | null,
): { items: T[]; sent: Sent; added: T[]; changed: T[]; removed: string[] } {
  const byId = new Map(local.map((i) => [i.id, i]));
  const next = { ...sent };
  const added: T[] = [];
  const changed: T[] = [];
  const removed: string[] = [];

  for (const { item: remote, deleted } of incoming) {
    const mine = byId.get(remote.id);
    if (deleted) {
      if (!mine || mine.changedAt <= remote.changedAt) {
        if (mine) { byId.delete(remote.id); removed.push(remote.id); }
        delete next[remote.id];
      }
      continue;
    }
    if (!mine) {
      // deleted here and not sent yet: the server's copy is one we already had, so don't bring it back
      if (remote.id in next && remote.changedAt <= next[remote.id]) continue;
      const item = keepDevice(remote, undefined);
      byId.set(remote.id, item);
      added.push(item);
      next[remote.id] = remote.changedAt;
    } else if (remote.changedAt > mine.changedAt) {
      const item = keepDevice(remote, mine);
      byId.set(remote.id, item);
      changed.push(item);
      next[remote.id] = remote.changedAt;
    } else if (remote.changedAt === mine.changedAt) {
      next[remote.id] = remote.changedAt;
      const fuller = fill?.(remote, mine);
      if (fuller) { byId.set(remote.id, fuller); changed.push(fuller); }
    }
    // otherwise the local copy is newer and will be sent next
  }

  // nothing new: hand back the same list, so re-pulling known rows doesn't look like a change (and sync again)
  if (!added.length && !changed.length && !removed.length) return { items: local, sent: next, added, changed, removed };

  // keep the existing order; new arrivals slot in newest-first by creation time
  const kept = local.filter((i) => byId.has(i.id)).map((i) => byId.get(i.id)!);
  const items = added.length
    ? [...kept, ...added].sort((a, b) => b.createdAt - a.createdAt)
    : kept;
  return { items, sent: next, added, changed, removed };
}

/** One copy per ID (the newest change wins), in case two copies ever end up in a list. */
export function dedupeById<T extends { id: string; changedAt: number }>(items: T[]): T[] {
  const seen = new Map<string, number>();
  items.forEach((it, i) => {
    const j = seen.get(it.id);
    if (j === undefined || items[j].changedAt < it.changedAt) seen.set(it.id, i);
  });
  if (seen.size === items.length) return items;
  const keep = new Set(seen.values());
  return items.filter((_, i) => keep.has(i));
}

/**
 * The filter for the next page of a pull: rows after the last one seen, by (server time, id). Time alone isn't enough:
 * rows saved together share a time, and a page could end partway through them.
 */
export function afterRow(ts: string, id: string): string {
  return `server_updated_at.gt."${ts}",and(server_updated_at.eq."${ts}",id.gt.${id})`;
}

// ---- First sync on a device --------------------------------------------------------------------------------------

/** The app's starter items, if nobody has touched them since. */
export const isUntouchedSample = (i: Syncable & { sample?: boolean }) => !!i.sample && i.changedAt <= i.createdAt;

/** When the account already has things, untouched starter items are dropped so they don't pile up across devices. */
export function dropUntouchedSamples<T extends Syncable & { sample?: boolean }>(items: T[], accountHasItems: boolean): T[] {
  return accountHasItems ? items.filter((i) => !isUntouchedSample(i)) : items;
}

// ---- Rows ↔ local items ------------------------------------------------------------------------------------------

const iso = (ms: number | null) => (ms == null ? null : new Date(ms).toISOString());
const ms = (s: string | null) => (s == null ? null : Date.parse(s));

export type LocalTask = Syncable & {
  listId: string; position: number; title: string; done: boolean; due: number | null; tag: string | null; priority: 'low' | 'normal' | 'high';
  completedAt: number | null; notifId: string | null; fired: boolean; sample?: boolean;
};
export type TaskRow = {
  id: string; user_id: string; list_id: string; position: number; title: string; done: boolean; due_at: string | null; tag: string | null;
  priority: 'low' | 'normal' | 'high'; created_at: string; completed_at: string | null; updated_at: string; deleted_at: string | null;
};

/** `fallbackListId` is only used for a task that has no list yet. */
export const taskToRow = (t: LocalTask, userId: string, fallbackListId = ''): TaskRow => ({
  id: t.id, user_id: userId, list_id: t.listId || fallbackListId, position: t.position ?? 0, title: clip(t.title, 500) || 'Untitled', done: t.done,
  due_at: iso(t.due), tag: t.tag ? clip(t.tag, 50) : null, priority: t.priority,
  created_at: iso(t.createdAt)!, completed_at: iso(t.completedAt), updated_at: iso(t.changedAt)!, deleted_at: null,
});

export const rowToTask = (r: Omit<TaskRow, 'user_id'>, now = Date.now()): Incoming<LocalTask> => {
  const due = ms(r.due_at);
  return {
    deleted: r.deleted_at != null,
    item: {
      id: r.id, listId: r.list_id, position: r.position ?? 0, title: r.title, done: r.done, due, tag: r.tag, priority: r.priority,
      createdAt: ms(r.created_at)!, completedAt: ms(r.completed_at), changedAt: ms(r.updated_at)!,
      notifId: null, fired: due != null && due <= now, // don't ring for things already due elsewhere
    },
  };
};

export type ListRow = {
  id: string; user_id: string; name: string; color: string; emoji: string | null; kind: string; position: number; sort_mode: string;
  archived_at: string | null; created_at: string; updated_at: string; deleted_at: string | null;
};

export const listToRow = (l: TaskList, userId: string): ListRow => ({
  id: l.id, user_id: userId, name: clip(l.name, 100) || 'Untitled list', color: l.color, emoji: l.emoji ? clip(l.emoji, 8) : null,
  kind: l.kind, position: l.position, sort_mode: l.sortMode ?? 'smart', archived_at: iso(l.archivedAt), created_at: iso(l.createdAt)!, updated_at: iso(l.changedAt)!,
  deleted_at: null,
});

export const rowToList = (r: Omit<ListRow, 'user_id'>): Incoming<TaskList> => ({
  deleted: r.deleted_at != null,
  item: {
    id: r.id, name: r.name, color: isColor(r.color) ? r.color : 'violet', emoji: r.emoji, kind: isKind(r.kind) ? r.kind : 'personal',
    position: r.position, sortMode: isSortMode(r.sort_mode) ? r.sort_mode : 'smart', archivedAt: ms(r.archived_at), createdAt: ms(r.created_at)!, changedAt: ms(r.updated_at)!,
  },
});

/** Lists keep nothing device-only, except knowing whether this device made it as the starter. */
export const keepListDevice = (remote: TaskList, local: TaskList | undefined): TaskList =>
  local?.starter ? { ...remote, starter: true } : remote;

export type CalcLine = { expr: string; result: string };
export type LocalNote = Syncable & {
  title: string; body: string; format?: NoteFormat | null; calc: CalcLine[] | null; reminder: number | null; pinned: boolean;
  updatedAt: number; notifId: string | null; fired: boolean; sample?: boolean; locked?: Locked | null; form?: NoteForm | null; folder?: string | null; photos?: Photo[] | null;
};
export type NoteRow = {
  id: string; user_id: string; title: string; body: string; format: NoteFormat | null; calc: CalcLine[] | null; reminder_at: string | null;
  pinned: boolean; created_at: string; updated_at: string; deleted_at: string | null; locked?: Locked | null; form?: NoteForm | null; folder?: string | null; photos?: Photo[] | null;
};

export const noteToRow = (n: LocalNote, userId: string): NoteRow => ({
  id: n.id, user_id: userId, title: clip(n.title, 500), body: clip(n.body, 100000), format: formatToSend(n.format, clip(n.body, 100000)), calc: n.calc,
  reminder_at: iso(n.reminder), pinned: n.pinned, created_at: iso(n.createdAt)!, updated_at: iso(n.changedAt)!, deleted_at: null, locked: n.locked ?? null, form: readForm(n.form, clip(n.body, 100000)), folder: readFolder(n.folder), photos: readPhotos(n.photos),
});

export const rowToNote = (r: Omit<NoteRow, 'user_id'>, now = Date.now()): Incoming<LocalNote> => {
  const reminder = ms(r.reminder_at);
  const changedAt = ms(r.updated_at)!;
  return {
    deleted: r.deleted_at != null,
    item: {
      id: r.id, title: r.title, body: r.body, format: readFormat(r.format, r.body), calc: Array.isArray(r.calc) ? r.calc : null, reminder, pinned: r.pinned, locked: readLocked(r.locked), form: readForm(r.form, r.body), folder: readFolder(r.folder), photos: readPhotos(r.photos),
      createdAt: ms(r.created_at)!, changedAt, updatedAt: changedAt,
      notifId: null, fired: reminder != null && reminder <= now,
    },
  };
};

/** Keeps this device's reminder details when a newer copy arrives; a changed reminder time rings again. */
export function keepTaskDevice(remote: LocalTask, local: LocalTask | undefined): LocalTask {
  if (!local) return remote;
  const sameDue = local.due === remote.due;
  return { ...remote, notifId: sameDue ? local.notifId : null, fired: sameDue ? local.fired : remote.fired, sample: local.sample };
}

const sameFormat = (a: LocalNote, b: LocalNote) => JSON.stringify(readFormat(a.format, a.body)) === JSON.stringify(readFormat(b.format, b.body));

export function keepNoteDevice(remote: LocalNote, local: LocalNote | undefined): LocalNote {
  if (!local) return remote;
  const same = local.reminder === remote.reminder;
  return {
    ...remote,
    notifId: same ? local.notifId : null,
    fired: same ? local.fired : remote.fired,
    // pinning elsewhere shouldn't reshuffle by "last edited"; only real edits move a note up
    updatedAt: local.title === remote.title && local.body === remote.body && sameFormat(local, remote) && local.locked?.d === remote.locked?.d && JSON.stringify(readPhotos(local.photos)) === JSON.stringify(readPhotos(remote.photos)) ? local.updatedAt : remote.updatedAt,
    sample: local.sample,
  };
}

/** A note pulled before this app knew about photos gets them back, instead of its next edit wiping them. */
export const fillNote = (remote: LocalNote, local: LocalNote): LocalNote | null =>
  remote.photos?.length && local.photos === undefined ? { ...local, photos: remote.photos } : null;

// ---- Sync status -------------------------------------------------------------------------------------------------

/** "offline" for network failures, "error" for everything else. */
export function classifyFailure(error: unknown): 'offline' | 'error' {
  const e = error as { name?: string; message?: string; status?: number } | null;
  if (!e) return 'error';
  if (e.name === 'TypeError' || e.name === 'AuthRetryableFetchError' || e.status === 0) return 'offline';
  if (/failed to fetch|network|load failed|fetch failed/i.test(e.message ?? '')) return 'offline';
  return 'error';
}

/** Waits before retrying after the nth failure in a row: 5 s, 15 s, 1 min, then 5 min. */
export const retryDelay = (failures: number) => [5_000, 15_000, 60_000, 300_000][Math.min(Math.max(failures, 1), 4) - 1];

// ---- Bringing another account's things into this one -------------------------------------------------------------

/**
 * Copies of the device's lists, tasks and notes with new IDs, for "Add them to my account". The old IDs belong to the
 * account they came from, and the database never hands a row to another account, so the copies need their own.
 * Tasks stay on (the copies of) their lists; everything is stamped now so it's sent.
 */
/**
 * A device's first sync with an account: whatever is here that the account doesn't have yet (not in `sent` after the
 * first pull) gets new IDs. Those items may still carry the IDs of the account that used this device before, whose
 * rows the database won't let this account write, and one refused row would stop every later upload. Items the
 * account already has keep their IDs, so the same person signing back in doesn't get duplicates.
 */
export function rekeyUnsent<L extends { id: string; starter?: boolean }, T extends { id: string; listId: string }, N extends { id: string }>(
  lists: L[], tasks: T[], notes: N[], sent: { lists: Sent; tasks: Sent; notes: Sent }, makeId: () => string,
): { lists: L[]; tasks: T[]; notes: N[]; listIds: Map<string, string>; noteIds: Map<string, string> } {
  const listIds = new Map(lists.filter((l) => !(l.id in sent.lists)).map((l) => [l.id, makeId()]));
  const noteIds = new Map(notes.filter((n) => !(n.id in sent.notes)).map((n) => [n.id, makeId()]));
  return {
    lists: lists.map((l) => (listIds.has(l.id) ? { ...l, id: listIds.get(l.id)! } : l)),
    tasks: tasks.map((t) => {
      const listId = listIds.get(t.listId) ?? t.listId;
      if (t.id in sent.tasks) return listId === t.listId ? t : { ...t, listId };
      return { ...t, id: makeId(), listId };
    }),
    notes: notes.map((n) => (noteIds.has(n.id) ? { ...n, id: noteIds.get(n.id)! } : n)),
    listIds, noteIds,
  };
}

/** The database refused a row because its ID belongs to another account (not a missing or expired sign-in). */
export function isRefusedRow(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === '42501' && /row-level security/i.test(e.message ?? '');
}

/** The database already has a row with this ID that this account can't see: it's someone else's. */
export const isTakenId = (error: unknown): boolean => (error as { code?: string } | null)?.code === '23505';

/** Who the device belongs to when `userId` signs in, and so what to do with what's on it. */
export type Claim =
  | 'mine' // already this account's
  | 'joined' // another tab just set the device up for this account
  | 'clear' // someone else's, all of it safe in their account: empty the device
  | 'unsaved' // someone else's, with changes that never reached their account: ask before losing them
  | 'offer' // written in the demo: ask whether to bring it along
  | 'take'; // nothing of anyone's here
export function claimFor(userId: string, d: { owner: string | null; savedOwner: string | null; unsent: number; written: number }): Claim {
  if (d.owner === userId) return 'mine';
  if (d.savedOwner === userId) return 'joined';
  if (d.owner) return d.unsent > 0 ? 'unsaved' : 'clear';
  return d.written > 0 ? 'offer' : 'take';
}

/**
 * After `rekeyUnsent`: a list carried over from another account that holds nothing of this person's own (no tasks, or
 * only untouched samples) merges into this account's list of the same name, instead of showing up as a second "Tasks".
 */
export function foldCarriedLists<L extends { id: string; name: string }, T extends { listId: string }>(
  lists: L[], tasks: T[], carried: Iterable<string>, sentLists: Sent, isSample: (t: T) => boolean,
): { lists: L[]; tasks: T[]; moved: Map<string, string> } {
  const key = (n: string) => n.trim().toLowerCase();
  const moved = new Map<string, string>();
  for (const id of carried) {
    const list = lists.find((l) => l.id === id);
    if (!list || !tasks.filter((t) => t.listId === id).every(isSample)) continue;
    const target = lists.find((l) => l.id in sentLists && key(l.name) === key(list.name));
    if (target) moved.set(id, target.id);
  }
  if (!moved.size) return { lists, tasks, moved };
  return {
    lists: lists.filter((l) => !moved.has(l.id)),
    tasks: tasks.map((t) => (moved.has(t.listId) ? { ...t, listId: moved.get(t.listId)! } : t)),
    moved,
  };
}

export function rekeyForNewAccount<L extends { id: string; starter?: boolean }, T extends { id: string; listId: string }, N extends { id: string }>(
  lists: L[], tasks: T[], notes: N[], makeId: () => string, now = Date.now(),
): { lists: L[]; tasks: T[]; notes: N[] } {
  const listIds = new Map(lists.map((l) => [l.id, makeId()]));
  return {
    lists: lists.map((l) => ({ ...l, id: listIds.get(l.id)!, starter: undefined, changedAt: now })),
    tasks: tasks.map((t) => ({ ...t, id: makeId(), listId: listIds.get(t.listId) ?? t.listId, changedAt: now })),
    notes: notes.map((n) => ({ ...n, id: makeId(), changedAt: now })),
  };
}
