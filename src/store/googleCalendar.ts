import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persisted } from './persist';
import { eventsUrl, MAX_EVENTS, readEvents, sampleEvents, type GoogleEvent } from '../lib/googleCalendar';
import { askGoogle, dropPermission, type Permission } from '../lib/googleToken';

const FRESH_FOR = 10 * 60000;

type GoogleCalendarState = {
  /** google: connected. sample: made-up events in the demo */
  source: 'google' | 'sample' | null;
  /** whose calendar it is, so Google doesn't ask which account every time */
  owner: string | null;
  events: GoogleEvent[];
  /** ids of events they chose not to see here; Google Calendar still has them */
  hidden: string[];
  hide: (id: string) => void;
  /** shows one hidden event again, or all of them */
  unhide: (id?: string) => void;
  fetchedAt: number;
  busy: boolean;
  /** why the last try didn't work, in words for the person */
  problem: string | null;
  /** tasks go to the app's own calendar in their Google account (see calendarSend) */
  sending: boolean;
  /** that calendar; kept after sending is turned off, so it can be deleted or used again */
  calendarId: string | null;
  /** fingerprint of the tasks Google was last given */
  sentAs: string;
  sendBusy: boolean;
  sendProblem: string | null;
  /** asks Google for permission if there isn't any, then gets the events. Only from a tap: it may open a popup */
  connect: () => Promise<void>;
  showSample: () => void;
  disconnect: () => void;
  /** gets newer events, if that needs no popup */
  refresh: () => Promise<void>;
};

// in memory only: whoever holds this can read the calendar for the next hour
let permission: Permission | null = null;
let turn = 0; // goes up when the calendar is disconnected or cleared, so late answers are dropped

export const SAY = {
  closed: null, // they closed it: nothing to explain
  blocked: 'Your browser blocked Google’s window. Allow pop-ups for this site, then try again.',
  declined: 'Google didn’t give permission, so nothing was read. To see your events, allow calendar access when Google asks.',
  failed: 'Couldn’t reach Google. Check your connection and try again.',
} as const;

export const canRefresh = () => !!permission && permission.until > Date.now();
/** What sending needs: the permission, and a way to tell that it was cleared while Google was answering. */
export const canSend = () => canRefresh() && permission!.send;
export const sendToken = () => (canSend() ? { token: permission!.token, turn } : null);
export const sameTurn = (t: number) => t === turn;
export const dropToken = () => { permission = null; };
/** Asks for the permission to send. Only from a tap: it opens a popup. Returns what went wrong, if anything did. */
export async function askToSend(): Promise<keyof typeof SAY | 'stale' | null> {
  if (canSend()) return null;
  const mine = turn;
  const answer = await askGoogle(useGoogleCalendar.getState().owner, true);
  if (mine !== turn) return 'stale';
  if (typeof answer === 'string') return answer;
  permission = answer;
  return answer.send ? null : 'declined';
}

export const useGoogleCalendar = create<GoogleCalendarState>()(
  persist(
    (set, get) => {
      const load = async (token: string) => {
        const mine = turn;
        set({ busy: true, problem: null });
        try {
          const events: GoogleEvent[] = [];
          let owner: string | null = null;
          let page: string | null = null;
          do {
            const stop = new AbortController();
            const timer = setTimeout(() => stop.abort(), 15000);
            const r: Response = await fetch(eventsUrl(Date.now(), page ?? undefined), { headers: { Authorization: `Bearer ${token}` }, signal: stop.signal }).finally(() => clearTimeout(timer));
            if (mine !== turn) return;
            if (r.status === 401) { permission = null; set({ problem: 'Google’s permission ran out. Tap Refresh to renew it.' }); return; }
            if (!r.ok) { set({ problem: r.status === 403 ? 'Google won’t let this app read calendars yet. Try again later.' : SAY.failed }); return; }
            const got = readEvents(await r.json());
            events.push(...got.events);
            owner ??= got.owner;
            page = got.next;
          } while (page && events.length < MAX_EVENTS);
          if (mine === turn) set({ source: 'google', events: events.slice(0, MAX_EVENTS), owner, fetchedAt: Date.now() });
        } catch {
          if (mine === turn) set({ problem: SAY.failed });
        } finally {
          if (mine === turn) set({ busy: false });
        }
      };
      return {
        source: null, owner: null, events: [], hidden: [], fetchedAt: 0, busy: false, problem: null,
        sending: false, calendarId: null, sentAs: '', sendBusy: false, sendProblem: null,
        hide: (id) => set((s) => ({ hidden: [...s.hidden.filter((x) => x !== id), id] })),
        unhide: (id) => set((s) => ({ hidden: id ? s.hidden.filter((x) => x !== id) : [] })),
        connect: async () => {
          if (get().busy) return;
          const { sending } = get();
          if (sending ? !canSend() : !canRefresh()) {
            const mine = turn;
            set({ problem: null });
            const answer = await askGoogle(get().owner, sending);
            if (mine !== turn) return;
            if (typeof answer === 'string') { set({ problem: SAY[answer] }); return; }
            permission = answer;
          }
          await load(permission!.token);
        },
        showSample: () => set({ source: 'sample', events: sampleEvents(Date.now()), owner: null, fetchedAt: Date.now(), problem: null }),
        disconnect: () => { if (permission) dropPermission(permission.token); clearGoogleCalendar(); },
        refresh: async () => {
          const { source, busy, fetchedAt } = get();
          const age = Date.now() - fetchedAt;
          if (source !== 'google' || busy || !canRefresh() || (age >= 0 && age < FRESH_FOR)) return;
          await load(permission!.token);
        },
      };
    },
    persisted('googleCalendar', { version: 1, partialize: ({ source, owner, events, hidden, fetchedAt, sending, calendarId, sentAs }) => ({ source, owner, events, hidden, fetchedAt, sending, calendarId, sentAs }) }),
  ),
);

/** Forgets the events, whose they were, and the permission to read more. */
export function clearGoogleCalendar() {
  turn += 1;
  permission = null;
  useGoogleCalendar.setState({ source: null, owner: null, events: [], hidden: [], fetchedAt: 0, busy: false, problem: null, sending: false, calendarId: null, sentAs: '', sendBusy: false, sendProblem: null });
}
