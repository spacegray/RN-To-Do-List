import { startTax, useRates } from './rates';
import { cancelReminder } from '../lib/reminders';
import { parseSaved } from '../lib/persistence';
import { initialCalc } from '../lib/calc';
import { flushPersisted } from './persist';
import { useCalc } from './calc';
import { useDrafts } from './drafts';
import { resetLists, tidyLists, useLists } from './lists';
import { starterNotes, useNotes } from './notes';
import { starterTasks, useTasks } from './tasks';
import { resetPersonal, useUI } from './ui';
import { forgetKeys } from './vault';
import { clearGoogleCalendar } from './googleCalendar';
import { clearWeather } from './weather';
import { clearPhotos } from './photos';

/*
 * What's on this device belongs to one account, or to the demo. Signing out empties it, so the next person never sees
 * the last one's things.
 */

const web = process.env.EXPO_OS === 'web' && typeof window !== 'undefined';
const CLEARED = 'daypad.cleared';
const read = (key: string) => { try { return web ? window.localStorage.getItem(key) : null; } catch { return null; } };

/** Changes every time any tab empties the device, so a tab that slept through it can tell. */
export const clearedStamp = () => read(CLEARED);

/** Web: the account the saved copy of this device belongs to, as the last tab to save it left it. */
export const savedOwner = (): string | null => parseSaved<{ userId?: string | null }>(read('daypad.sync'))?.state.userId ?? null;

/** Empties the device: lists, tasks, notes, calculator and its tax rate, half-typed text, picked colors, Google events and the weather's place. Light or dark stays. */
export function clearDevice() {
  forgetKeys();
  for (const t of useTasks.getState().tasks) if (t.notifId) cancelReminder(t.notifId);
  for (const n of useNotes.getState().notes) if (n.notifId) cancelReminder(n.notifId);
  useTasks.setState({ tasks: [], filter: 'all', lastDeleted: null, lastBatch: null });
  useNotes.setState({ notes: [], editingId: null, lastDeleted: null });
  resetLists();
  useCalc.setState({ ...initialCalc });
  useRates.setState({ tax: startTax });
  useDrafts.setState({ values: {} });
  useUI.setState(resetPersonal());
  clearGoogleCalendar();
  clearWeather();
  clearPhotos();
  if (web) { try { window.localStorage.setItem(CLEARED, `${Date.now()}.${Math.random()}`); } catch { /* storage blocked */ } }
  flushPersisted();
}

/** Opens the app without an account. The first time on an empty device, it starts with a few examples to try. */
export function enterDemo() {
  const first = !useUI.getState().demo;
  if (first && !useTasks.getState().tasks.length && !useNotes.getState().notes.length) {
    useTasks.setState({ tasks: starterTasks() });
    useNotes.setState({ notes: starterNotes() });
    tidyLists();
  }
  useUI.setState({ demo: true });
}

/** Lists the person made or changed (not the one the app starts with). */
export const ownLists = () => useLists.getState().lists.filter((l) => !(l.starter && l.changedAt <= l.createdAt));
