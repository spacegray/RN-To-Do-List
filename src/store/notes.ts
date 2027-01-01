import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { uuid } from './storage';
import { withUuids } from '../lib/sync';
import { persisted } from './persist';
import type { TapeLine } from '../lib/calc';
import type { NoteFormat } from '../lib/noteFormat';
import { isBlank, newForm, type NoteForm } from '../lib/noteForm';
import type { Locked } from '../lib/noteLock';
import { readPhotos, type Photo } from '../lib/photos';
import { cancelReminder, scheduleReminder } from '../lib/reminders';

export type Note = {
  id: string;
  title: string;
  body: string;
  /** which characters are bold, colored and so on (see lib/noteFormat); ignored when it isn't for this text */
  format?: NoteFormat | null;
  /** made from a template: what's in its boxes (see lib/noteForm); `body` holds the same as text */
  form?: NoteForm | null;
  /** its photos (see lib/photos); the files are kept elsewhere */
  photos?: Photo[] | null;
  /** the folder it's in (see lib/folders); none when empty */
  folder?: string | null;
  calc: TapeLine[] | null; // a saved result (one line) or a full tape
  reminder: number | null;
  notifId: string | null;
  fired: boolean;
  pinned: boolean;
  createdAt: number;
  /** last edit to the title or text (ms), for sorting */
  updatedAt: number;
  /** last change that should sync (ms); the newest change wins */
  changedAt: number;
  /** a locked note: `body`, `format`, `calc` and `form` are empty and this holds them, encrypted (see lib/noteLock) */
  locked?: Locked | null;
  /** one of the app's starter notes */
  sample?: boolean;
};

type NotesState = {
  notes: Note[];
  editingId: string | null;
  lastDeleted: Note | null;
  create: (init?: Partial<Pick<Note, 'title' | 'body' | 'calc' | 'form' | 'folder'>>) => string;
  update: (id: string, patch: Partial<Pick<Note, 'title' | 'body' | 'format' | 'form'>>) => void;
  togglePin: (id: string) => void;
  setFolder: (id: string, folder: string | null) => void;
  setPhotos: (id: string, photos: Photo[]) => void;
  addPhoto: (id: string, photo: Photo) => void;
  setReminder: (id: string, at: number | null) => void;
  remove: (id: string) => void;
  undoRemove: () => void;
  open: (id: string | null) => void;
  markFired: (id: string) => void;
  pruneEmpty: (id: string) => void;
};

// the starter note's tape; an earlier version ended on a number that's a known hate symbol, replaced on load (v3)
const SAMPLE_TAPE = [{ expr: '1,250 × 0.2', result: '250' }, { expr: '250 + 1,250', result: '1,500' }];
const OLD_TAPE_RESULT = '1,' + '488';
/** The examples the demo starts with. */
export const starterNotes = (now = Date.now()): Note[] => [
  {
    id: uuid(), title: 'Café invoice', body: 'Includes the 20% rush fee. Send before Friday.',
    calc: SAMPLE_TAPE,
    reminder: null, notifId: null, fired: false, pinned: true, createdAt: now, updatedAt: now, changedAt: now, sample: true,
  },
  {
    id: uuid(), title: 'Gift ideas', body: 'Film camera strap, the blue ceramic mug, concert tickets.',
    calc: null, reminder: null, notifId: null, fired: false, pinned: false, createdAt: now - 86400000, updatedAt: now - 86400000, changedAt: now - 86400000, sample: true,
  },
];

export const useNotes = create<NotesState>()(
  persist(
    (set, get) => ({
      notes: starterNotes(),
      editingId: null,
      lastDeleted: null,

      create: (init = {}) => {
        const t = Date.now();
        const note: Note = {
          id: uuid(), title: init.title ?? '', body: init.body ?? '', calc: init.calc ?? null, form: init.form ?? null, folder: init.folder ?? null,
          reminder: null, notifId: null, fired: false, pinned: false, createdAt: t, updatedAt: t, changedAt: t,
        };
        set((s) => ({ notes: [note, ...s.notes], editingId: note.id }));
        return note.id;
      },

      update: (id, patch) =>
        set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now(), changedAt: Date.now() } : n)) })),

      togglePin: (id) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned, changedAt: Date.now() } : n)) })),

      setFolder: (id, folder) => set((s) => ({ notes: s.notes.map((n) => (n.id === id && (n.folder ?? null) !== folder ? { ...n, folder, changedAt: Date.now() } : n)) })),

      setPhotos: (id, photos) => set((s) => ({ notes: s.notes.map((n) => (n.id === id && !n.locked ? { ...n, photos: readPhotos(photos), updatedAt: Date.now(), changedAt: Date.now() } : n)) })),
      addPhoto: (id, photo) => { const n = get().notes.find((x) => x.id === id); if (n) get().setPhotos(id, [...(n.photos ?? []), photo]); },

      setReminder: (id, at) => {
        const note = get().notes.find((n) => n.id === id);
        if (!note) return;
        if (note.notifId) cancelReminder(note.notifId);
        set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, reminder: at, notifId: null, fired: false, changedAt: Date.now() } : n)) }));
        if (at) {
          scheduleReminder({ title: note.title || 'Note reminder', body: note.body.slice(0, 120) || 'Open Plan & Figure to see your note.', at })
            .then((notifId) => notifId && set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, notifId } : n)) })));
        }
      },

      remove: (id) => {
        const note = get().notes.find((n) => n.id === id);
        if (!note) return;
        if (note.notifId) cancelReminder(note.notifId);
        set((s) => ({ notes: s.notes.filter((n) => n.id !== id), lastDeleted: { ...note, notifId: null }, editingId: null }));
      },

      undoRemove: () => {
        const last = get().lastDeleted;
        // a fresh stamp, so the restore wins over a delete that may already have synced
        if (last) set((s) => ({ notes: [{ ...last, changedAt: Date.now() }, ...s.notes], lastDeleted: null }));
      },

      open: (editingId) => set({ editingId }),
      markFired: (id) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, fired: true } : n)) })),

      /** A new note closed with nothing in it is discarded instead of cluttering the list. */
      pruneEmpty: (id) => {
        const n = get().notes.find((x) => x.id === id);
        // a template nobody typed in counts as empty too
        const untouched = !!n?.form && !isBlank(n.form) && n.updatedAt === n.createdAt && !n.pinned && n.body === newForm(n.form.k).body;
        if (n && (untouched || (!n.title.trim() && !n.body.trim() && !n.calc)) && !n.photos?.length && !n.reminder && !n.locked) set((s) => ({ notes: s.notes.filter((x) => x.id !== id) }));
      },
    }),
    persisted('notes', {
      version: 3,
      partialize: (s) => ({ notes: s.notes }),
      // v2: UUIDs and change stamps for sync; the starter notes are recognised by title
      // v3: the starter note's old tape is swapped for the new one (stamped, so the fix syncs)
      migrate: (saved) => {
        const v = (saved ?? {}) as { notes?: Note[] };
        const notes = Array.isArray(v.notes)
          ? withUuids(v.notes).map((n) => ({ ...n, changedAt: n.changedAt ?? n.updatedAt, sample: n.sample ?? (n.title === 'Café invoice' || n.title === 'Gift ideas') }))
            .map((n) => (n.calc?.some((l) => l.result === OLD_TAPE_RESULT && l.expr === '248 + 1,240') ? { ...n, calc: SAMPLE_TAPE, changedAt: Date.now() } : n))
          : starterNotes();
        return { notes };
      },
    }),
  ),
);

export const sortedNotes = (notes: Note[]) =>
  [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
