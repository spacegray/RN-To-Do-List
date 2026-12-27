import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Text, TextInput, View } from 'react-native';
import { create } from 'zustand';
import { Bouncy } from './Bouncy';
import { RowPress } from './RowPress';
import { CalendarIcon, SkyIcon, Sliders, SyncIcon } from './Icons';
import { linkProps } from './Links';
import { SheetFrame, TextLink } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke, type, type ThemeColors } from '../theme/tokens';
import { themed } from '../theme/styles';
import { isLedger } from '../theme/look';
import { eventDue, eventsByDay, inAccount, isLong, longEvents, sayLong, sayWhen, timeOn, type GoogleEvent } from '../lib/googleCalendar';
import { calendarOffered, calendarPending } from '../lib/googleToken';
import { loadGoogle } from '../lib/googleSignIn';
import { canLocate } from '../lib/salesTax';
import { degrees, forecastFor, sayWeather, type Place } from '../lib/weather';
import { useNow } from '../lib/useNow';
import { useAuth } from '../store/auth';
import { canRefresh, useGoogleCalendar } from '../store/googleCalendar';
import { selectCurrent, useLists } from '../store/lists';
import { allSent, pushTasks, removeCalendar, startSending, stopSending, useWaiting, waitingCount } from '../store/calendarSend';
import { useTasks } from '../store/tasks';
import { useUI } from '../store/ui';
import { play } from '../lib/sounds';
import { findPlaces, placeHere, useWeather } from '../store/weather';

/*
 * What the calendar shows beside tasks: the weather, and events from Google Calendar. Tasks are filled with their
 * list's color; events are outlined, so the two are told apart by shape and not by color alone.
 */

type Extras = {
  /** the settings, and which half comes first */
  setup: 'google' | 'weather' | null;
  event: GoogleEvent | null;
  /** asking whether to send tasks, and whether they've said not now (until the page is reopened) */
  offer: boolean; notNow: boolean;
};
const useExtras = create<Extras>(() => ({ setup: null, event: null, offer: false, notNow: false }));
const openSetup = (setup: 'google' | 'weather' = 'google') => { void loadGoogle(); useExtras.setState({ setup }); }; // loaded early: a popup has to open right on the tap
const openEvent = (event: GoogleEvent) => useExtras.setState({ event });
export const closeCalendarExtras = () => useExtras.setState({ setup: null, event: null, offer: false, notNow: false });

const eventInk = (c: ThemeColors) => (isLedger() ? c.muted : c.mode === 'dark' ? '#7FD6A8' : '#1F7A4D');

/** Keeps the forecast and events fresh while a calendar is on screen. Both skip it when what they have is new enough. */
export function useCalendarFeeds() {
  const now = useNow();
  const place = useWeather((s) => s.place);
  useEffect(() => { void useWeather.getState().refresh(); void useGoogleCalendar.getState().refresh(); }, [now, place]);
}

/** The events to show: everything but the ones they hid. */
function useShownEvents() {
  const events = useGoogleCalendar((s) => s.events);
  const hidden = useGoogleCalendar((s) => s.hidden);
  return useMemo(() => (hidden.length ? events.filter((e) => !hidden.includes(e.id)) : events), [events, hidden]);
}
/** Events by day. Long ones aren't in it: LongEvents shows them once. */
export function useEventDays() {
  const events = useShownEvents();
  return useMemo(() => eventsByDay(events.filter((e) => !isLong(e))), [events]);
}
/** Events longer than a week, once each, above the days from `from` up to `to`. */
export function LongEvents({ from, to }: { from: number; to: number }) {
  const c = useTheme();
  const long = longEvents(useShownEvents(), from, to);
  if (!long.length) return null;
  return (
    <View style={[styles.long, { borderColor: c.rule }]}>
      <Text style={[type.label, { color: c.muted }]}>Ongoing</Text>
      {long.map((e) => (
        <RowPress key={e.id} accessibilityRole="button" accessibilityLabel={`Event: ${e.title}, ${sayLong(e, from)}`} line onPress={() => openEvent(e)} style={styles.row}>
          <View style={[styles.ring, { borderColor: eventInk(c) }]} />
          <Text style={[styles.rowText, { color: c.ink }]} numberOfLines={1}>{e.title}</Text>
          <Text style={[styles.time, { color: c.muted }]}>{sayLong(e, from)}</Text>
        </RowPress>
      ))}
    </View>
  );
}
export const countEvents = (n: number) => (n ? `, ${n} ${n === 1 ? 'event' : 'events'}` : '');

/** A day's forecast in words, or nothing. */
export function useSayWeather() {
  const now = useNow();
  const { days, unit } = useWeather();
  return (day: number) => { const w = forecastFor(days, day, now); return w ? `. ${sayWeather(w, unit)}` : ''; };
}

/** Icon, high and low for a day. Empty when there's no forecast for it. */
export function DayForecast({ day, short = false }: { day: number; /** the high only */ short?: boolean }) {
  const c = useTheme();
  const now = useNow();
  const unit = useWeather((s) => s.unit);
  const w = useWeather((s) => forecastFor(s.days, day, now));
  if (!w) return null;
  return (
    <View pointerEvents="none" role="img" accessibilityLabel={sayWeather(w, unit)} style={styles.sky}>
      <SkyIcon sky={w.sky} size={short ? 14 : 16} color={c.muted} />
      <Text style={[styles.temp, short && { fontSize: 11 }, { color: c.muted }]}>{degrees(w.high, unit)}°{short ? '' : <Text>/{degrees(w.low, unit)}°</Text>}</Text>
    </View>
  );
}

/** An event in the month (one line) or week view. */
export function EventChip({ e, day, compact, slim }: { e: GoogleEvent; day: number; compact?: boolean; slim?: boolean }) {
  const c = useTheme();
  const ink = eventInk(c);
  return (
    <RowPress accessibilityRole="button" accessibilityLabel={`Event: ${e.title}, ${timeOn(e, day)}`} onPress={() => openEvent(e)}
      style={[compact ? styles.chip : styles.block, slim && { paddingHorizontal: 4 }, { borderColor: ink, backgroundColor: c.card }]}>
      <Text style={[compact ? styles.chipText : styles.blockText, slim && { fontSize: 12.5, lineHeight: 16 }, { color: c.ink }]} numberOfLines={compact ? 1 : 3}>{e.title}</Text>
      {compact ? null : <Text style={[styles.time, slim && { fontSize: 11 }, { color: c.muted, marginTop: 1 }]}>{timeOn(e, day)}</Text>}
    </RowPress>
  );
}

/** An event on one line, in the week agenda and the day panel. */
export function EventRow({ e, day }: { e: GoogleEvent; day: number }) {
  const c = useTheme();
  return (
    <RowPress accessibilityRole="button" accessibilityLabel={`Event: ${e.title}, ${timeOn(e, day)}`} line onPress={() => openEvent(e)} style={styles.row}>
      <View style={[styles.ring, { borderColor: eventInk(c) }]} />
      <Text style={[styles.rowText, { color: c.ink }]} numberOfLines={1}>{e.title}</Text>
      <Text style={[styles.time, { color: c.muted }]}>{timeOn(e, day)}</Text>
    </RowPress>
  );
}
/** The small mark for an event where only dots fit. */
export function EventDot() {
  return <View style={[styles.dot, { borderColor: eventInk(useTheme()) }]} />;
}

const at = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
/** "9:40 am", or "Dec 22" when it wasn't today. */
const updated = (ms: number, now: number) => (new Date(ms).toDateString() === new Date(now).toDateString() ? at(ms) : new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));

/** The line under a calendar: whose weather it is, and the way in to set both up. */
export function CalendarExtrasLine() {
  const c = useTheme();
  const place = useWeather((s) => s.place);
  const source = useGoogleCalendar((s) => s.source);
  const set = !!(place || source);
  return (
    <View style={styles.line}>
      <Bouncy accessibilityRole="button" onPress={() => openSetup(set ? 'google' : 'weather')} style={[styles.small, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Text style={[styles.smallText, { color: c.ink }]}>{set ? 'Calendar settings' : 'Add the weather'}</Text>
      </Bouncy>
      {place ? <Credit place={place} /> : null}
    </View>
  );
}
/** Turns sending on, and says how it went. Only from a tap: Google asks in a popup. True once the tasks are on their way. */
const sendAndSay = async () => {
  await startSending();
  const { sending, sendProblem } = useGoogleCalendar.getState();
  if (sendProblem) useUI.getState().showToast({ message: sendProblem });
  else if (sending && allSent()) useUI.getState().showToast({ message: 'Your tasks are in Google, on a calendar called Plan & Figure. If Google Calendar is open, refresh it' });
  return sending;
};
/** Gets the newest events and sends what changed. The first time, it opens the way in instead. */
const sync = async () => {
  if (useGoogleCalendar.getState().source !== 'google') { openSetup(); return; }
  const before = useGoogleCalendar.getState().fetchedAt;
  await useGoogleCalendar.getState().connect();
  await pushTasks();
  const { problem: trouble, sendProblem, fetchedAt, events, sending } = useGoogleCalendar.getState();
  const problem = trouble ?? sendProblem;
  if (problem) useUI.getState().showToast({ message: problem });
  else if (fetchedAt !== before) {
    // reading and sending are separate choices, so ask when only one is on (once: after "Not now" it's a message)
    const offer = !sending && waitingCount() > 0;
    if (offer && !useExtras.getState().notNow) { useExtras.setState({ offer: true }); return; }
    const got = `${events.length} ${events.length === 1 ? 'event' : 'events'}`;
    useUI.getState().showToast({
      message: offer ? `Got ${got} from Google. Your tasks aren’t being sent there` : `Google Calendar is up to date: ${got}${!sending ? '' : allSent() ? ', and your tasks are sent' : '. Your tasks will follow in a moment'}`,
      ...(offer ? { action: { label: 'Send my tasks', run: () => { void sendAndSay(); } } } : {}),
    });
  }
};
/** What the Google buttons need to know. */
function useGoogleState() {
  const { source, busy: loading, sendBusy, sending } = useGoogleCalendar();
  const on = source === 'google';
  const waiting = useWaiting(); // also redraws this when tasks change, so the count below is current
  // Google's window has to open right on the tap, so its script is fetched before, and only for people who've connected
  useEffect(() => { if (calendarOffered && on) void loadGoogle(); }, [on]);
  return { on, busy: loading || sendBusy, waiting, unsent: on && !sending ? waitingCount() : 0 };
}
/** On the calendar's toolbar: Connect the first time, then Sync, with the settings beside it. Hidden until it's offered. */
export function CalendarSyncButton({ iconOnly = false }: { /** once connected; Connect keeps its name */ iconOnly?: boolean }) {
  const c = useTheme();
  const { on, busy, waiting } = useGoogleState();
  if (!calendarOffered) return null;
  const short = iconOnly && on;
  return (<>
    <Bouncy accessibilityRole="button" accessibilityLabel={busy ? 'Syncing Google Calendar' : on ? `Sync Google Calendar${waiting ? '. Some tasks are waiting to be sent' : ''}` : 'Connect Google Calendar'} disabled={busy} onPress={() => { void sync(); }}
      style={[styles.sync, short && styles.syncRound, { borderColor: c.edge, backgroundColor: on ? c.card : c.lime }]}>
      {busy ? <ActivityIndicator size="small" color={on ? c.ink : c.onLime} style={{ width: 16, height: 16 }} /> : on ? <SyncIcon size={16} color={c.ink} /> : <CalendarIcon size={16} color={c.onLime} />}
      {waiting ? <View style={[styles.waiting, { backgroundColor: c.violet, borderColor: c.card }]} /> : null}
      {short ? null : <Text style={[styles.syncText, { color: on ? c.ink : c.onLime }]}>{on ? 'Sync' : 'Connect'}</Text>}
    </Bouncy>
    {on ? (
      <Bouncy accessibilityRole="button" accessibilityLabel="Calendar settings" onPress={() => openSetup()} style={[styles.sync, styles.syncRound, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Sliders size={17} color={c.ink} />
      </Bouncy>
    ) : null}
  </>);
}
/** At the top of Your week: the next step with Google Calendar, whichever it is. Nothing once events and tasks both flow. */
export function CalendarConnect() {
  const c = useTheme();
  const { on, busy, waiting, unsent } = useGoogleState();
  const notNow = useExtras((s) => s.notNow);
  if (!calendarOffered || (on && !waiting && (!unsent || notNow))) return null;
  const label = !on ? 'Connect Google Calendar' : waiting ? 'Send changes to Google' : 'Send my tasks to Google';
  return (
    <Bouncy accessibilityRole="button" disabled={busy} onPress={() => { if (on && !waiting) useExtras.setState({ offer: true }); else void sync(); }}
      style={[styles.connect, { borderColor: c.edge, backgroundColor: c.lime }, busy && { opacity: 0.6 }]}>
      {on ? <SyncIcon size={17} color={c.onLime} /> : <CalendarIcon size={17} color={c.onLime} />}
      <Text style={[styles.buttonText, { color: c.onLime }]}>{busy ? 'One moment…' : label}</Text>
    </Bouncy>
  );
}
/** Asks once, after Sync, whether their dated tasks should go to Google too. */
function SendOffer() {
  const c = useTheme();
  const { sendBusy } = useGoogleCalendar();
  const { unsent } = useGoogleState();
  const later = () => useExtras.setState({ offer: false, notNow: true });
  const send = () => { void sendAndSay().then((ok) => { if (ok) useExtras.setState({ offer: false }); }); };
  return (
    <SheetFrame title="Send your tasks to Google?" onClose={later}>
      <Text style={[styles.body, { color: c.ink }]}>{unsent === 1 ? '1 task with a due date isn’t' : `${unsent} tasks with due dates aren’t`} in your Google Calendar yet.</Text>
      <Text style={[styles.note, { color: c.muted, marginTop: 6 }]}>Plan & Figure adds a calendar of its own to your Google account and keeps your dated tasks on it. It can’t change your other calendars.</Text>
      <View style={styles.actions}>
        <Bouncy accessibilityRole="button" disabled={sendBusy} onPress={send} style={[styles.button, { borderColor: c.edge, backgroundColor: c.lime }, sendBusy && { opacity: 0.6 }]}>
          <Text style={[styles.buttonText, { color: c.onLime }]}>{sendBusy ? 'One moment…' : 'Send my tasks'}</Text>
        </Bouncy>
        <Bouncy accessibilityRole="button" onPress={later} style={[styles.button, { borderColor: c.edge, backgroundColor: c.card }]}>
          <Text style={[styles.buttonText, { color: c.ink }]}>Not now</Text>
        </Bouncy>
      </View>
      <PendingNote />
    </SheetFrame>
  );
}
/** Open-Meteo asks for a link wherever its data shows. */
function Credit({ place }: { place: Place }) {
  const c = useTheme();
  return (
    <Text style={[styles.credit, { color: c.muted }]}>
      {place.name.split(',')[0]} · <Text {...linkProps('https://open-meteo.com/')} style={{ textDecorationLine: 'underline', color: c.muted }}>Weather data by Open-Meteo.com</Text>
    </Text>
  );
}

// ---- One event ---------------------------------------------------------------------------------------------------

function EventSheet({ e }: { e: GoogleEvent }) {
  const c = useTheme();
  const list = useLists(selectCurrent);
  const owner = useGoogleCalendar((s) => s.owner);
  const now = useNow();
  const unit = useWeather((s) => s.unit);
  const w = useWeather((s) => forecastFor(s.days, e.start, now));
  const close = () => useExtras.setState({ event: null });
  const make = () => {
    if (!list) return;
    const [t] = useTasks.getState().addMany([e.title], list.id, { asTyped: true, due: () => eventDue(e) });
    if (t) play('add');
    if (t) useUI.getState().showToast({ message: `Added "${t.title}" to ${list.name}`, action: { label: 'Undo', run: () => useTasks.getState().removeMany([t.id]) } });
    close();
  };
  const hide = () => {
    useGoogleCalendar.getState().hide(e.id);
    useUI.getState().showToast({ message: `Hid "${e.title}"`, action: { label: 'Undo', run: () => useGoogleCalendar.getState().unhide(e.id) } });
    close();
  };
  return (
    <SheetFrame title={e.title} onClose={close}>
      <Text style={[type.label, { color: c.muted }]}>{e.id.startsWith('sample-') ? 'Sample event' : 'From Google Calendar'}</Text>
      <Text style={[styles.body, { color: c.ink }]}>{sayWhen(e)}</Text>
      {e.place ? <Text style={[styles.body, { color: c.ink }]}>{e.place}</Text> : null}
      {w ? <View style={[styles.sky, { marginTop: 8 }]}><SkyIcon sky={w.sky} size={18} color={c.muted} /><Text style={[styles.note, { color: c.muted }]}>{sayWeather(w, unit)}</Text></View> : null}
      <View style={styles.actions}>
        <Bouncy accessibilityRole="button" onPress={make} style={[styles.button, { borderColor: c.edge, backgroundColor: c.lime }]}>
          <Text style={[styles.buttonText, { color: c.onLime }]}>Make it a task</Text>
        </Bouncy>
        {e.link ? (
          <Bouncy {...linkProps(inAccount(e.link, owner))} style={[styles.button, { borderColor: c.edge, backgroundColor: c.card }]}>
            <Text style={[styles.buttonText, { color: c.ink }]}>Open in Google Calendar</Text>
          </Bouncy>
        ) : null}
        <Bouncy accessibilityRole="button" onPress={hide} style={[styles.button, { borderColor: c.edge, backgroundColor: c.card }]}>
          <Text style={[styles.buttonText, { color: c.ink }]}>Hide this event</Text>
        </Bouncy>
      </View>
      <Text style={[styles.fine, { color: c.muted }]}>Hiding it here doesn’t change your Google Calendar. You can bring it back in Calendar settings.</Text>
    </SheetFrame>
  );
}

// ---- Setting them up ---------------------------------------------------------------------------------------------

function WeatherSetup() {
  const c = useTheme();
  const { place, unit, choose, setUnit } = useWeather();
  const [changing, setChanging] = useState(false);
  const [text, setText] = useState('');
  const [found, setFound] = useState<Place[] | null>(null);
  const [say, setSay] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = (p: Place) => { choose(p); setChanging(false); setText(''); setFound(null); setSay(''); };
  const search = async () => {
    if (text.trim().length < 2 || busy) return;
    setBusy(true); setSay('');
    const r = await findPlaces(text);
    setBusy(false); setFound(r);
    if (!r) setSay('Couldn’t search. Check your connection and try again.');
    else if (!r.length) setSay('No place by that name. Try the city on its own, or a ZIP code.');
  };
  const here = async () => {
    if (busy) return;
    setBusy(true); setSay('');
    const r = await placeHere();
    setBusy(false);
    if (r === 'denied') setSay('Your browser didn’t share your location. You can type a city instead.');
    else if (r === 'failed') setSay('Couldn’t find your location. You can type a city instead.');
    else pick(r);
  };
  if (place && !changing) {
    return (
      <View style={[styles.card, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Text style={[styles.cardTitle, { color: c.ink }]}>{place.name}</Text>
        <View style={[styles.actions, { marginTop: 10 }]} accessibilityRole="radiogroup" accessibilityLabel="Degrees">
          {(['F', 'C'] as const).map((u) => (
            <Bouncy key={u} accessibilityRole="radio" aria-checked={unit === u} accessibilityLabel={u === 'F' ? 'Fahrenheit' : 'Celsius'} onPress={() => setUnit(u)}
              style={[styles.button, { borderColor: c.edge, backgroundColor: unit === u ? c.tab : c.card }]}>
              <Text style={[styles.buttonText, { color: unit === u ? c.onTab : c.ink }]}>°{u}</Text>
            </Bouncy>
          ))}
        </View>
        <View style={styles.links}>
          <TextLink onPress={() => setChanging(true)}>Change place</TextLink>
          <TextLink onPress={() => choose(null)}>Turn off weather</TextLink>
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.card, { borderColor: c.edge, backgroundColor: c.card }]}>
      <Text style={[styles.note, { color: c.muted }]}>A small forecast on each day, up to 16 days ahead.</Text>
      <View style={styles.search}>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={() => { void search(); }} placeholder="City or ZIP code" placeholderTextColor={c.muted}
          accessibilityLabel="City or ZIP code" returnKeyType="search" autoCorrect={false} maxLength={80}
          style={[styles.field, { color: c.ink, borderColor: c.edge, backgroundColor: c.bg }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
        <Bouncy accessibilityRole="button" onPress={() => { void search(); }} style={[styles.button, { borderColor: c.edge, backgroundColor: c.lime }]}>
          <Text style={[styles.buttonText, { color: c.onLime }]}>Search</Text>
        </Bouncy>
      </View>
      {found?.map((p) => (
        <RowPress key={p.name} accessibilityRole="button" onPress={() => pick(p)} style={[styles.found, { borderColor: c.rule }]}>
          <Text style={[styles.foundText, { color: c.ink }]}>{p.name}</Text>
        </RowPress>
      ))}
      <View style={styles.links}>
        {canLocate() ? <TextLink onPress={() => { void here(); }}>Use my location</TextLink> : null}
        {place ? <TextLink onPress={() => setChanging(false)}>Keep {place.name.split(',')[0]}</TextLink> : null}
        {busy ? <ActivityIndicator size="small" color={c.muted} /> : null}
      </View>
      {say ? <Text role="status" style={[styles.note, { color: c.danger, marginTop: 8 }]}>{say}</Text> : null}
      <Text style={[styles.fine, { color: c.muted }]}>
        The place, rounded to about 10 km, goes to <Text {...linkProps('https://open-meteo.com/')} style={styles.under}>Open-Meteo</Text> for the forecast. It stays on this device. Place names from <Text {...linkProps('https://www.geonames.org/')} style={styles.under}>GeoNames</Text>.
      </Text>
    </View>
  );
}

/** Prepares people for Google's warning, until Google approves the app. */
function PendingNote() {
  const c = useTheme();
  if (!calendarPending) return null;
  return <Text style={[styles.fine, { color: c.muted }]}>Google is still reviewing this feature, so you may see a warning that the app isn’t verified. To carry on, choose Advanced, then continue.</Text>;
}

/** Tasks to Google: off until they turn it on, and a second question from Google. */
function SendSetup() {
  const c = useTheme();
  const { sending, calendarId: here, sendBusy, sendProblem } = useGoogleCalendar();
  const calendarId = useUI((s) => s.googleCalendarId) || here;
  const waiting = useWaiting();
  const [sure, setSure] = useState(false);
  const count = sending ? waitingCount() : 0;
  return (
    <View style={[styles.card, { borderColor: c.edge, backgroundColor: c.card, marginTop: 10 }]}>
      <Text style={[styles.cardTitle, { color: c.ink }]}>{sending ? 'Sending your tasks to Google' : 'Send your tasks to Google'}</Text>
      {sending ? (<>
        <Text role="status" style={[styles.note, { color: c.muted }]}>
          {sendBusy ? 'Sending…' : waiting ? 'Some changes haven’t been sent yet. Tap Sync on the calendar.' : `Up to date: ${count} ${count === 1 ? 'task' : 'tasks'} with a due date`}
        </Text>
        <Text style={[styles.fine, { color: c.muted }]}>Changes here go out by themselves for about an hour after you tap Sync. Changes made in Google aren’t brought back.</Text>
        <View style={styles.links}><TextLink onPress={stopSending}>Stop sending</TextLink></View>
      </>) : (<>
        <Text style={[styles.note, { color: c.muted }]}>Plan & Figure adds a calendar of its own to your Google account and keeps your dated tasks on it. It can’t change your other calendars.</Text>
        <View style={styles.actions}>
          <Bouncy accessibilityRole="button" disabled={sendBusy} onPress={() => { setSure(false); void startSending(); }} style={[styles.button, { borderColor: c.edge, backgroundColor: c.lime }, sendBusy && { opacity: 0.6 }]}>
            <Text style={[styles.buttonText, { color: c.onLime }]}>{sendBusy ? 'One moment…' : 'Send my tasks'}</Text>
          </Bouncy>
        </View>
        <PendingNote />
        {calendarId && !sendBusy ? (<>
          {sure ? <Text style={[styles.note, { color: c.ink, marginTop: 12 }]}>This deletes the Plan & Figure calendar and everything on it from Google. Your tasks here stay.</Text> : null}
          <View style={styles.links}>
            <TextLink onPress={() => { if (sure) void removeCalendar(); setSure(!sure); }}>{sure ? 'Yes, delete it from Google' : 'Delete the calendar from Google'}</TextLink>
            {sure ? <TextLink onPress={() => setSure(false)}>Keep it</TextLink> : null}
          </View>
        </>) : null}
      </>)}
      {sendProblem ? <Text role="alert" style={[styles.note, { color: c.danger, marginTop: 8 }]}>{sendProblem}</Text> : null}
    </View>
  );
}

function GoogleSetup() {
  const c = useTheme();
  const now = useNow();
  const { source, owner, events, hidden, unhide, fetchedAt, busy, problem, connect, disconnect, showSample } = useGoogleCalendar();
  const signedIn = useAuth((s) => !!s.session);
  const gone = events.filter((e) => hidden.includes(e.id)).length;
  const go = () => { void connect().then(() => pushTasks()); };
  const key = (label: string, onPress: () => void) => (
    <Bouncy accessibilityRole="button" onPress={onPress} disabled={busy} style={[styles.button, { borderColor: c.edge, backgroundColor: c.lime }, busy && { opacity: 0.6 }]}>
      <Text style={[styles.buttonText, { color: c.onLime }]}>{busy ? 'Getting your events…' : label}</Text>
    </Bouncy>
  );
  return (
    <View style={[styles.card, { borderColor: c.edge, backgroundColor: c.card }]}>
      {source === 'google' ? (<>
        <Text style={[styles.cardTitle, { color: c.ink }]}>{owner ?? 'Connected'}</Text>
        <Text style={[styles.note, { color: c.muted }]}>{events.length} {events.length === 1 ? 'event' : 'events'}, updated {updated(fetchedAt, now)}</Text>
        <View style={styles.actions}>{key('Refresh', go)}</View>
        <Text style={[styles.fine, { color: c.muted }]}>{canRefresh() ? 'New events appear by themselves for about an hour, then tap Refresh.' : 'Tap Refresh to get new events. Google’s window may open for a moment.'}</Text>
        <View style={styles.links}><TextLink onPress={disconnect}>Disconnect and remove events</TextLink></View>
      </>) : source === 'sample' ? (<>
        <Text style={[styles.cardTitle, { color: c.ink }]}>Sample events</Text>
        <Text style={[styles.note, { color: c.muted }]}>Made-up events, so you can see how yours would look.</Text>
        <View style={styles.actions}>{key('Connect Google Calendar', go)}</View>
        <PendingNote />
        <View style={styles.links}><TextLink onPress={disconnect}>Remove them</TextLink></View>
      </>) : (<>
        <Text style={[styles.note, { color: c.muted }]}>See your events beside your tasks. Plan & Figure can read your main calendar, not change it. Events stay on this device and are never saved to your account.</Text>
        <View style={styles.actions}>{key('Connect Google Calendar', go)}</View>
        <PendingNote />
        {signedIn ? null : <View style={styles.links}><TextLink onPress={showSample}>Try it with sample events</TextLink></View>}
      </>)}
      {source && gone ? <View style={styles.links}><TextLink onPress={() => unhide()}>{`Show ${gone} hidden ${gone === 1 ? 'event' : 'events'}`}</TextLink></View> : null}
      {problem ? <Text role="alert" style={[styles.note, { color: c.danger, marginTop: 8 }]}>{problem}</Text> : null}
    </View>
  );
}

export function CalendarExtrasHost() {
  const c = useTheme();
  const { setup, event, offer } = useExtras();
  const connected = useGoogleCalendar((s) => s.source === 'google');
  const weather = (
    <View key="weather">
      <Text accessibilityRole="header" style={[type.label, styles.section, { color: c.muted }]}>Weather</Text>
      <WeatherSetup />
    </View>
  );
  const google = calendarOffered ? (
    <View key="google">
      <Text accessibilityRole="header" style={[type.label, styles.section, { color: c.muted }]}>Google Calendar</Text>
      <GoogleSetup />
      {connected ? <SendSetup /> : null}
    </View>
  ) : null;
  return (<>
    {setup ? (
      <SheetFrame title="Calendar settings" onClose={() => useExtras.setState({ setup: null })}>
        {setup === 'google' ? [google, weather] : [weather, google]}
      </SheetFrame>
    ) : null}
    {offer ? <SendOffer /> : null}
    {event ? <EventSheet e={event} /> : null}
  </>);
}

const styles = themed({
  sky: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  temp: { fontFamily: font.mono, fontSize: 12 },
  chip: { borderWidth: 1.5, borderRadius: 5, paddingHorizontal: 3 },
  chipText: { fontFamily: font.bold, fontSize: 11.5 },
  block: { borderWidth: 1.5, borderLeftWidth: 4, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 5 },
  blockText: { fontFamily: font.bold, fontSize: 15, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 3 },
  rowText: { flex: 1, fontFamily: font.bold, fontSize: 15 },
  time: { fontFamily: font.mono, fontSize: 12 },
  long: { borderBottomWidth: 1, paddingBottom: 6, marginBottom: 9 },
  ring: { width: 10, height: 10, borderRadius: 3, borderWidth: 2 },
  dot: { width: 5, height: 5, borderRadius: 1, borderWidth: 1.5 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6, marginTop: 4, marginBottom: 8 },
  small: { borderWidth: 1.5, borderRadius: radius.pill, minHeight: 36, paddingHorizontal: 12, justifyContent: 'center' },
  smallText: { fontFamily: font.bold, fontSize: 13 },
  sync: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: stroke },
  connect: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, borderRadius: radius.pill, borderWidth: stroke, paddingHorizontal: 14, marginBottom: 10 },
  waiting: { position: 'absolute', top: -3, right: -1, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  syncRound: { width: 38, paddingHorizontal: 0, justifyContent: 'center' },
  syncText: { fontFamily: font.bold, fontSize: 14 },
  credit: { fontFamily: font.medium, fontSize: 12, flexShrink: 1 },
  section: { marginTop: 12, marginBottom: 8 },
  card: { borderWidth: stroke, borderRadius: radius.md, padding: 14 },
  cardTitle: { fontFamily: font.bold, fontSize: 17 },
  body: { fontFamily: font.medium, fontSize: 17, lineHeight: 24, marginTop: 6 },
  note: { fontFamily: font.medium, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  fine: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, marginTop: 12 },
  under: { textDecorationLine: 'underline' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  button: { borderWidth: stroke, borderRadius: radius.pill, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center' },
  buttonText: { fontFamily: font.bold, fontSize: 15 },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 18, marginTop: 12 },
  search: { flexDirection: 'row', gap: 8, marginTop: 12 },
  field: { flex: 1, minWidth: 0, minHeight: 44, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 14, fontFamily: font.medium, fontSize: 16 },
  found: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 1 },
  foundText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, paddingVertical: 6 },
});
