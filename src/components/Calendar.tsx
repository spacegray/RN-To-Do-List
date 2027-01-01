import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { LinearTransition, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Bouncy } from './Bouncy';
import { useTourTarget } from './tour';
import { DayGlow, DragTask, dayArea, daySpot } from './dayDrag';
import { RowPress } from './RowPress';
import { CalendarConnect, CalendarExtrasLine, CalendarSyncButton, DayForecast, EventChip, EventDot, EventRow, LongEvents, countEvents, useCalendarFeeds, useEventDays, useSayWeather } from './CalendarExtras';
import { MicButton } from './MicButton';
import { useDictation } from '../lib/useDictation';
import { CalendarIcon, Chevron, Close } from './Icons';
import { ListDot } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, listSwatch, motion, radius, stroke, type } from '../theme/tokens';
import { liftRoom, round, themed } from '../theme/styles';
import { isLedger } from '../theme/look';
import { useTasks, type Task } from '../store/tasks';
import { useLists, selectCurrent } from '../store/lists';
import { useUI } from '../store/ui';
import { play } from '../lib/sounds';
import { addDays, addMonths, byDay, dayKey, dueOnDay, monthGrid, startOfDay, weekDays } from '../lib/calendar';
import { commaPieces, formatDue, splitTasks } from '../lib/parseTask';
import { useNow } from '../lib/useNow';
import { swiping } from '../lib/swipeGuard';
import type { GoogleEvent } from '../lib/googleCalendar';

/*
 * Calendar views of due tasks from every active list, in list colours: a mini month for the shelf, a month and a week
 * view for the middle pane, and a week agenda and strip for the right panel. Tasks without a due date don't show.
 * The weather and Google Calendar events beside them come from CalendarExtras.
 */

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthName = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const shortMonth = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
/** "Dec 21 – 27", "Dec 28 – Jan 3" */
const weekName = (a: number, b: number) => {
  const [x, y] = [new Date(a), new Date(b)];
  const md = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${md(x)} – ${x.getMonth() === y.getMonth() ? y.getDate() : md(y)}`;
};
const dayName = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const time = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();

const slotName = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' }).replace(/^(\d+) (\w+)$/, '$2 $1');

/** A day's outline: dashed while it's empty, thicker for today and the picked day. No fill, so the grid shows through. */
const slot = (c: ReturnType<typeof useTheme>, { today, picked, empty }: { today: boolean; picked?: boolean; empty: boolean }) => ({
  borderWidth: isLedger() ? 1 : picked || today ? 2 : 1.5,
  ...(isLedger() ? { backgroundColor: c.card } : null),
  borderStyle: empty && !today && !picked && !isLedger() ? 'dashed' as const : 'solid' as const,
  borderColor: today ? c.violet : picked || isLedger() ? c.edge : c.mode === 'dark' ? 'rgba(244,241,234,0.34)' : 'rgba(17,17,17,0.34)',
});

/** A square in the month: the same outline, solid, and strong enough to stand out from the page's grid. */
const square = (c: ReturnType<typeof useTheme>, { today, picked, inMonth }: { today: boolean; picked: boolean; inMonth: boolean }) => ({
  borderWidth: isLedger() ? (picked || today ? 2 : 1) : picked || today ? 3 : 2,
  borderColor: today ? c.violet : picked ? c.edge : isLedger() ? c.edge : c.mode === 'dark' ? `rgba(244,241,234,${inMonth ? 0.42 : 0.24})` : `rgba(17,17,17,${inMonth ? 0.42 : 0.24})`,
  backgroundColor: isLedger() ? (picked ? c.soft : inMonth ? c.card : 'transparent') : picked ? c.cardAlt : 'transparent',
});

/** Due tasks on active lists, grouped by day, plus each list's colour. */
function useDueTasks(includeDone = true) {
  const tasks = useTasks((s) => s.tasks);
  const lists = useLists((s) => s.lists);
  return useMemo(() => {
    const color = new Map(lists.filter((l) => l.archivedAt == null).map((l) => [l.id, l.color]));
    const shown = tasks.filter((t) => t.due != null && color.has(t.listId) && (includeDone || !t.done));
    return { days: byDay(shown), color: (t: Task) => color.get(t.listId) ?? 'violet' };
  }, [tasks, lists, includeDone]);
}

export type OpenTask = (t: Task) => void;

// ---- Mini month (bottom of the shelf) ----------------------------------------------------------------------------

export function MiniCalendar() {
  const c = useTheme();
  const now = useNow();
  const [at, setAt] = useState(now);
  const { days, color } = useDueTasks(false);
  const open = useUI((s) => s.openCalendar);
  const today = dayKey(now);
  return (
    <View style={[styles.mini, { borderColor: c.rule }]}>
      <View style={styles.row}>
        <Text style={[type.label, { color: c.muted, flex: 1 }]}>{monthName(at)}</Text>
        <Bouncy accessibilityRole="button" accessibilityLabel="Previous month" hitSlop={6} onPress={() => setAt(addMonths(at, -1))}><Chevron dir="left" size={14} color={c.ink} /></Bouncy>
        <Bouncy accessibilityRole="button" accessibilityLabel="Next month" hitSlop={6} onPress={() => setAt(addMonths(at, 1))}><Chevron size={14} color={c.ink} /></Bouncy>
        <Bouncy accessibilityRole="button" accessibilityLabel="Open the calendar" hitSlop={6} onPress={() => open('month', at, null)}
          style={[styles.miniOpen, { borderColor: c.edge, backgroundColor: c.card }]}>
          <CalendarIcon size={17} color={c.ink} />
        </Bouncy>
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((d) => <Text key={d} style={[styles.miniHead, { color: c.muted }]}>{d[0]}</Text>)}
      </View>
      {monthGrid(at).map((week, w) => (
        <View key={w} style={styles.week}>
          {week.map(({ day, inMonth }) => {
            const due = days.get(dayKey(day)) ?? [];
            const isToday = dayKey(day) === today;
            return (
              <RowPress key={day} ref={daySpot('mini', day)} accessibilityRole="button" accessibilityLabel={`${dayName(day)}, ${due.length} due`}
                onPress={() => open('month', day, day)} style={[styles.miniDay, isToday && { backgroundColor: c.lime }]}>
                <DayGlow day={day} radius={7} />
                <Text style={[styles.miniNum, { color: isToday ? c.onLime : c.ink, opacity: inMonth ? 1 : 0.35 }]}>{new Date(day).getDate()}</Text>
                <View style={styles.dots}>
                  {due.slice(0, 3).map((t) => <View key={t.id} style={[styles.dot, { backgroundColor: listSwatch(color(t), c.mode).fill }]} />)}
                </View>
              </RowPress>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ---- Month and week views (middle pane) --------------------------------------------------------------------------

function Chip({ t, color, onOpen, compact, slim }: { t: Task; color: string; onOpen: OpenTask; compact?: boolean; /** in a narrow column: small enough that words stay whole */ slim?: boolean }) {
  const c = useTheme();
  const sw = listSwatch(color, c.mode);
  return (
    <DragTask task={t} color={color} small={compact || slim}>
    <RowPress accessibilityRole="button" accessibilityLabel={`${t.title}, due ${formatDue(t.due!)}`} onPress={() => onOpen(t)}
      style={[compact ? styles.chip : styles.weekItem, compact ? { backgroundColor: sw.fill } : { borderLeftColor: sw.fill, backgroundColor: c.cardAlt }, slim && styles.slim, t.done && { opacity: 0.5 }]}>
      <Text style={[compact ? styles.chipText : styles.weekText, slim && styles.slimText, { color: compact ? sw.ink : c.ink, textDecorationLine: t.done ? 'line-through' : 'none' }]} numberOfLines={compact ? 1 : 3}>
        {t.title}
      </Text>
      {compact ? null : <Text style={[styles.weekTime, slim && { fontSize: 11 }, { color: c.muted }]}>{time(t.due!)}</Text>}
    </RowPress>
    </DragTask>
  );
}

/** The whole slot, behind its tasks: tasks are buttons too, and a button can't hold another button. */
function DayButton({ day, count, events, picked, onPress }: { day: number; count: number; events: number; picked: boolean; onPress: () => void }) {
  return <RowPress accessibilityRole="button" accessibilityLabel={`${dayName(day)}, ${count} due${countEvents(events)}`} aria-selected={picked} onPress={onPress} style={[StyleSheet.absoluteFill, { borderRadius: 8 }]} />;
}

export function CalendarView({ onOpen, help }: { onOpen: OpenTask; /** no header above it, so it has the ? itself */ help?: boolean }) {
  const c = useTheme();
  const now = useNow();
  const { width } = useWindowDimensions();
  const narrow = width < 768;
  const view = useUI((s) => s.calendar) ?? 'month';
  const at = useUI((s) => s.calendarAt);
  const picked = useUI((s) => s.calendarDay);
  const { openCalendar, closeCalendar } = useUI.getState();
  const { days, color } = useDueTasks(true);
  const events = useEventDays();
  useCalendarFeeds();
  const today = dayKey(now);

  const daysRef = useTourTarget('calendar.days');
  const viewsRef = useTourTarget('calendar.views');
  const syncRef = useTourTarget('calendar.sync');
  const step = (n: number) => openCalendar(view, view === 'month' ? addMonths(at, n) : addDays(at, 7 * n));
  const pick = (day: number) => openCalendar(view, at, picked != null && dayKey(picked) === dayKey(day) ? null : day);
  const week = weekDays(at);
  const [room, setRoom] = useState(0); // this pane's width: the shelf and side panel can leave it much narrower than the screen
  const folded = narrow || (room > 0 && room < 660); // Today, Month, Week and Sync get a row of their own
  const tight = folded || (room > 0 && room < 800);
  const shown = view === 'month' ? monthGrid(at).flat().map((d) => d.day) : week;
  const title = view === 'month' ? (tight ? shortMonth(at) : monthName(at)) : weekName(week[0], week[6]);

  const todayBtn = <Bouncy accessibilityRole="button" onPress={() => openCalendar(view, now, now)} style={[styles.pill, narrow && styles.pillSlim, { borderColor: c.edge, backgroundColor: c.card }]}><Text style={[styles.pillText, { color: c.ink }]}>Today</Text></Bouncy>;
  const views = <View ref={viewsRef} style={[styles.row, { gap: 6 }]}>{(['month', 'week'] as const).map((v) => (
    <Bouncy key={v} accessibilityRole="radio" aria-checked={view === v} onPress={() => openCalendar(v)}
      style={[styles.pill, narrow && styles.pillSlim, { borderColor: c.edge, backgroundColor: view === v ? c.tab : c.card }]}>
      <Text style={[styles.pillText, { color: view === v ? c.onTab : c.ink }]}>{v === 'month' ? 'Month' : 'Week'}</Text>
    </Bouncy>
  ))}</View>;

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <View style={[styles.row, { marginTop: 10, gap: 6 }]}>
        {tight ? null : <CalendarIcon size={20} color={c.ink} />}
        <Text style={[styles.title, folded && { flex: 1 }, width < 350 && { fontSize: 21 }, { color: c.ink }]} accessibilityRole="header" numberOfLines={1}>{title}</Text>
        <Bouncy accessibilityRole="button" accessibilityLabel={view === 'month' ? 'Previous month' : 'Previous week'} onPress={() => step(-1)} style={[styles.round, { borderColor: c.edge, backgroundColor: c.card }]}><Chevron dir="left" size={16} color={c.ink} /></Bouncy>
        {folded ? null : todayBtn}
        <Bouncy accessibilityRole="button" accessibilityLabel={view === 'month' ? 'Next month' : 'Next week'} onPress={() => step(1)} style={[styles.round, { borderColor: c.edge, backgroundColor: c.card }]}><Chevron size={16} color={c.ink} /></Bouncy>
        {folded ? null : <><View style={{ flex: 1 }} /><View ref={syncRef} style={[styles.row, { gap: 6 }]}><CalendarSyncButton /></View>{views}</>}
        {help && width >= 350 ? <Bouncy accessibilityRole="button" accessibilityLabel="How this works" onPress={() => useUI.getState().openTour()} style={[styles.round, { borderColor: c.edge, backgroundColor: c.card }]}><Text style={[styles.pillText, { color: c.ink }]}>?</Text></Bouncy> : null}
        <Bouncy accessibilityRole="button" accessibilityLabel="Close the calendar" onPress={closeCalendar} style={[styles.round, { borderColor: c.edge, backgroundColor: c.card }]}><Close size={16} color={c.ink} /></Bouncy>
      </View>
      {folded ? <View style={[styles.row, { gap: 6, marginTop: 8, flexWrap: 'wrap' }]}>{todayBtn}{views}<View ref={syncRef} style={[styles.row, { gap: 6, marginLeft: 'auto' }]}><CalendarSyncButton iconOnly /></View></View> : null}

      <View ref={dayArea('view')} collapsable={false} style={{ flex: 1, marginTop: 12 }}>
      <View ref={daysRef} pointerEvents="none" style={StyleSheet.absoluteFill} />
      <ScrollView style={[{ flex: 1 }, liftRoom.out]} contentContainerStyle={[liftRoom.in, { paddingBottom: 12 }]}>
        <LongEvents from={shown[0]} to={addDays(shown[shown.length - 1], 1)} />
        {view === 'month' ? (
          <View>
            <View style={styles.week}>{WEEKDAYS.map((d) => <Text key={d} style={[type.label, styles.head, { color: c.muted }]}>{narrow ? d[0] : d}</Text>)}</View>
            {monthGrid(at).map((wk, w) => (
              <View key={w} style={styles.week}>
                {wk.map(({ day, inMonth }) => {
                  const due = days.get(dayKey(day)) ?? [];
                  const evs = events.get(dayKey(day)) ?? [];
                  const room = Math.max(1, 3 - due.length); // tasks first, and always one event
                  const hidden = Math.max(0, due.length - 3) + Math.max(0, evs.length - room);
                  const isToday = dayKey(day) === today;
                  const isPicked = picked != null && dayKey(picked) === dayKey(day);
                  return (
                    <View key={day} ref={daySpot('view', day)} collapsable={false}
                      style={[styles.cell, square(c, { today: isToday, picked: isPicked, inMonth }), { minHeight: narrow ? 48 : 84 }]}>
                      <DayButton day={day} count={due.length} events={evs.length} picked={isPicked} onPress={() => pick(day)} />
                  <DayGlow day={day} radius={8} />
                      <View pointerEvents="none" style={styles.cellHead}>
                        <Text style={[styles.cellNum, { color: c.ink, opacity: inMonth ? 1 : 0.35 }]}>{new Date(day).getDate()}</Text>
                        {narrow ? null : <DayForecast day={day} short />}
                      </View>
                      {narrow ? (
                        <View pointerEvents="none" style={styles.dots}>{due.slice(0, 3).map((t) => <View key={t.id} style={[styles.dot, { backgroundColor: listSwatch(color(t), c.mode).fill }]} />)}{evs.length ? <EventDot /> : null}</View>
                      ) : (
                        <>
                          {due.slice(0, 3).map((t) => <Chip key={t.id} t={t} color={color(t)} onOpen={onOpen} compact />)}
                          {evs.slice(0, room).map((e) => <EventChip key={e.id} e={e} day={day} compact />)}
                          {hidden ? <Text pointerEvents="none" style={[styles.more, { color: c.muted }]}>+{hidden} more</Text> : null}
                        </>
                      )}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        ) : (
          <View style={narrow ? null : styles.week}>
            {week.map((day) => {
              const due = days.get(dayKey(day)) ?? [];
              const evs = events.get(dayKey(day)) ?? [];
              const isToday = dayKey(day) === today;
              const isPicked = picked != null && dayKey(picked) === dayKey(day);
              return (
                <View key={day} ref={daySpot('view', day)} collapsable={false}
                  style={[narrow ? styles.weekRow : styles.weekCol, slot(c, { today: isToday, picked: isPicked, empty: !due.length && !evs.length })]}>
                  <DayButton day={day} count={due.length} events={evs.length} picked={isPicked} onPress={() => pick(day)} />
                  <DayGlow day={day} radius={8} />
                  <View pointerEvents="none" style={[styles.slotDay, narrow && styles.slotHead]}>
                    <Text style={[type.label, { color: isToday ? c.violet : c.muted }]}>{isToday ? 'Today' : narrow ? dayName(day) : slotName(day)}</Text>
                    <DayForecast day={day} />
                  </View>
                  {evs.map((e) => <EventChip key={e.id} e={e} day={day} slim={!narrow} />)}
                  {due.map((t) => <Chip key={t.id} t={t} color={color(t)} onOpen={onOpen} slim={!narrow} />)}
                  {due.length || evs.length ? null : narrow
                    ? <View pointerEvents="none" style={styles.row}><Text style={[styles.nothing, { color: c.muted }]}>Nothing due</Text><Text style={[styles.slotPlus, { color: c.muted }]}>+</Text></View>
                    : <Text pointerEvents="none" style={[styles.slotPlus, { color: c.muted }]}>+</Text>}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
      </View>
      {picked != null ? <DayBar day={picked} tasks={days.get(dayKey(picked)) ?? []} events={events.get(dayKey(picked)) ?? []} color={color} onOpen={onOpen} /> : (<>
        <Text style={[styles.hint, { color: c.muted }]}>Pick a day to see it and add tasks due then.</Text>
        <CalendarExtrasLine />
      </>)}
    </View>
  );
}

/** The picked day: its tasks, and a field to add tasks due that day to the open list. */
function DayBar({ day, tasks, events, color, onOpen }: { day: number; tasks: Task[]; events: GoogleEvent[]; color: (t: Task) => string; onOpen: OpenTask }) {
  const c = useTheme();
  const current = useLists(selectCurrent);
  const [text, setText] = useState('');
  const talk = useDictation(text, setText);
  const bits = commaPieces(text); // commas stay in one task unless asked
  const add = (pieces = splitTasks(text)) => {
    if (!current) return;
    talk.drop();
    // read times and words like "5pm" against that day; anything without a time is due at 9 am
    const made = useTasks.getState().addMany(pieces, current.id, { now: new Date(startOfDay(day)), due: (p) => p ?? dueOnDay(day, null, false) });
    if (!made.length) return;
    play('add');
    setText('');
    useUI.getState().showToast({ message: `Added ${made.length === 1 ? `"${made[0].title}"` : `${made.length} tasks`} to ${current.name}, due ${dayName(day)}` });
  };
  // swipe down (or tap) to shrink it to its title, up to open it
  const open = useUI((s) => s.dayBarOpen);
  const setOpen = (dayBarOpen: boolean) => useUI.setState({ dayBarOpen });
  const drag = useSharedValue(0);
  const y0 = useSharedValue(0); // where the finger landed, so quick flicks count in full
  const pan = Gesture.Pan().activeOffsetY([-8, 8]).failOffsetX([-24, 24])
    .onBegin((e) => { y0.set(e.absoluteY); })
    .onStart(() => { scheduleOnRN(swiping, true); })
    .onUpdate((e) => { drag.set(Math.max(open ? 0 : -24, Math.min(open ? 60 : 0, e.absoluteY - y0.get()))); })
    .onEnd((e) => {
      const dy = e.absoluteY - y0.get();
      drag.set(withSpring(0, motion.spring));
      if (Math.abs(dy) > 24) scheduleOnRN(setOpen, dy < 0);
    })
    .onFinalize(() => { scheduleOnRN(swiping, false); });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: drag.value }] }));
  return (
    <Animated.View layout={LinearTransition.duration(motion.base)} style={[styles.dayBar, { borderColor: c.edge, backgroundColor: c.card }, moved]}>
      <GestureDetector gesture={pan} touchAction="none">
        {/* the swipe sits on a plain view: on the web a button loses the finger once it slides outside */}
        <View collapsable={false}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${dayName(day)}, ${tasks.length} due${countEvents(events.length)}. ${open ? 'Collapse' : 'Expand'}`} aria-expanded={open} onPress={() => setOpen(!open)} style={styles.dayHead}>
          <View style={[styles.grab, { backgroundColor: c.muted }]} />
          <View style={styles.row}>
            <Text style={[type.title, { color: c.ink, flex: 1, fontSize: 19, lineHeight: 24 }]}>{dayName(day)}</Text>
            <DayForecast day={day} />
            <Text style={[type.label, { color: c.muted, marginHorizontal: 8 }]}>{tasks.length} due</Text>
            <View style={{ transform: [{ rotate: open ? '90deg' : '-90deg' }] }}><Chevron size={16} color={c.ink} /></View>
          </View>
        </Pressable>
        </View>
      </GestureDetector>
      {open ? (<>
      {events.map((e) => <EventRow key={e.id} e={e} day={day} />)}
      {tasks.map((t) => (
        <DragTask key={t.id} task={t} color={color(t)}>
        <RowPress line accessibilityRole="button" onPress={() => onOpen(t)} style={[styles.row, { gap: 8, paddingVertical: 4 }]}>
          <ListDot color={color(t)} size={9} />
          <Text style={[styles.dayTask, { color: c.ink, textDecorationLine: t.done ? 'line-through' : 'none' }]} numberOfLines={1}>{t.title}</Text>
          <Text style={[type.label, { color: c.muted, textTransform: 'none' }]}>{time(t.due!)}</Text>
        </RowPress>
        </DragTask>
      ))}
      <View style={[styles.row, { gap: 6, marginTop: 8 }]}>
        <TextInput value={text} onChangeText={(v) => { talk.drop(); setText(v); }} onSubmitEditing={() => add()} blurOnSubmit={false} submitBehavior="submit"
          placeholder={`Add for ${new Date(day).toLocaleDateString('en-US', { weekday: 'long' })}…`} placeholderTextColor={isLedger() ? c.muted : '#6E6B78'}
          accessibilityLabel={`New task due ${dayName(day)}`}
          style={[styles.dayInput, { borderColor: c.edge }, isLedger() && { backgroundColor: c.card, color: c.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
        <MicButton label={`Speak a task for ${dayName(day)}`} size={42} {...talk.mic} />
        <Bouncy accessibilityRole="button" accessibilityLabel="Add" onPress={() => add()} style={[styles.round, { borderColor: c.edge, backgroundColor: c.coral, width: 42, height: 42, borderRadius: round(42) }]}>
          <Text style={[styles.plus, { color: c.onCoral }]}>+</Text>
        </Bouncy>
      </View>
      {bits.length ? (
        <Bouncy accessibilityRole="button" onPress={() => add(bits)} style={[styles.breakUp, { borderColor: c.edge, backgroundColor: c.lime }]}>
          <Text style={[styles.breakText, { color: c.onLime }]}>Break into {bits.length} tasks</Text>
        </Bouncy>
      ) : null}
      </>) : null}
    </Animated.View>
  );
}

// ---- Right panel: the week ahead ---------------------------------------------------------------------------------

/** Overdue, then today and the next 6 days, open tasks only. */
export function WeekAgenda({ onOpen }: { onOpen: OpenTask }) {
  const c = useTheme();
  const now = useNow();
  const { days, color } = useDueTasks(false);
  const events = useEventDays();
  const sky = useSayWeather();
  const showing = useUI((s) => s.calendar !== null && !s.home); // it's already open beside this
  useCalendarFeeds();
  const today = startOfDay(now);
  const overdue = [...days.entries()].filter(([k]) => k < dayKey(today)).flatMap(([, ts]) => ts);
  const ahead = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const rows = (ts: Task[]) => ts.map((t) => (
    <DragTask key={t.id} task={t} color={color(t)}>
    <RowPress line accessibilityRole="button" accessibilityLabel={`${t.title}, ${formatDue(t.due!)}`} onPress={() => onOpen(t)} style={[styles.row, { gap: 7, paddingVertical: 3 }]}>
      <ListDot color={color(t)} size={10} />
      <Text style={[styles.dayTask, { color: c.ink }]} numberOfLines={1}>{t.title}</Text>
      <Text style={[styles.agendaTime, { color: c.muted }]}>{time(t.due!)}</Text>
    </RowPress>
    </DragTask>
  ));
  return (
    <View ref={dayArea('week')} collapsable={false} style={{ flexShrink: 1 }}>
    <ScrollView style={liftRoom.out} contentContainerStyle={liftRoom.in} showsVerticalScrollIndicator={false}>
      <CalendarConnect />
      {overdue.length ? (
        <View style={[styles.agendaSlot, { borderWidth: 1.5, borderColor: c.danger }]}>
          <Text style={[styles.agendaDay, { color: c.danger }]}>Overdue</Text>
          {rows(overdue)}
        </View>
      ) : null}
      <LongEvents from={today} to={addDays(today, 7)} />
      {ahead.map((d, i) => {
        const ts = days.get(dayKey(d)) ?? [];
        const evs = events.get(dayKey(d)) ?? [];
        const busy = ts.length || evs.length;
        const name = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayName(d);
        const look = [styles.agendaSlot, isLedger() ? [styles.agendaRule, { borderColor: c.rule }] : slot(c, { today: i === 0, empty: !busy })];
        const head = <View style={[styles.slotHead, { flex: busy ? undefined : 1 }]}><Text style={[styles.agendaDay, { color: i === 0 ? c.violet : c.muted }]}>{name}</Text><DayForecast day={d} /></View>;
        // an empty day is a button that opens the week on that day, ready to add something
        return busy ? <View key={d} ref={daySpot('week', d)} collapsable={false} style={look}><DayGlow day={d} />{head}{evs.map((e) => <EventRow key={e.id} e={e} day={d} />)}{rows(ts)}</View> : (
          <RowPress key={d} ref={daySpot('week', d)} accessibilityRole="button" accessibilityLabel={`${name}, nothing due${sky(d)}. Add something`} onPress={() => useUI.getState().openCalendar('week', d, d)} style={[look, styles.row]}>
            <DayGlow day={d} />{head}<Text style={[styles.slotPlus, { color: c.muted, marginLeft: 8 }]}>+</Text>
          </RowPress>
        );
      })}
      {showing ? null : (
        <Bouncy accessibilityRole="button" onPress={() => useUI.getState().openCalendar('month', now, null)} style={[styles.openCal, { borderColor: c.edge, backgroundColor: c.card }]}>
          <CalendarIcon size={17} color={c.ink} />
          <Text style={[styles.pillText, { color: c.ink }]}>Open calendar</Text>
        </Bouncy>
      )}
      <CalendarExtrasLine />
    </ScrollView>
    </View>
  );
}

/** One line under a task's details: how much is due this week, with a dot strip; pressing it shows the week. */
export function WeekStrip({ onPress, vertical = false }: { onPress: () => void; vertical?: boolean }) {
  const c = useTheme();
  const now = useNow();
  const { days, color } = useDueTasks(false);
  const week = Array.from({ length: 7 }, (_, i) => addDays(startOfDay(now), i));
  const count = week.reduce((n, d) => n + (days.get(dayKey(d))?.length ?? 0), 0);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`This week, ${count} due. Show the week`} onPress={onPress}
      style={vertical ? styles.stripV : [styles.strip, { borderColor: c.rule }]}>
      {vertical ? null : (
        <View style={styles.row}>
          <Text style={[styles.dayTask, { color: c.ink }]}>This week · {count} due</Text>
          <Chevron size={14} color={c.ink} />
        </View>
      )}
      <View style={vertical ? { gap: 8 } : [styles.row, { gap: 3, marginTop: 6 }]}>
        {week.map((d, i) => {
          const due = days.get(dayKey(d)) ?? [];
          return (
            <View key={d} style={[styles.stripDay, { borderColor: i === 0 ? c.lime : c.rule }]}>
              <Text style={[styles.stripText, { color: i === 0 ? c.ink : c.muted }]}>{WEEKDAYS[(new Date(d).getDay() + 6) % 7][0]}</Text>
              <View style={styles.dots}>{due.slice(0, 3).map((t) => <View key={t.id} style={[styles.dot, { backgroundColor: listSwatch(color(t), c.mode).fill }]} />)}</View>
            </View>
          );
        })}
      </View>
    </Pressable>
  );
}


const styles = themed({
  row: { flexDirection: 'row', alignItems: 'center' },
  title: { fontFamily: font.black, fontSize: 26, letterSpacing: -0.5, flexShrink: 1 },
  pill: { minHeight: 38, paddingHorizontal: 13, borderRadius: radius.pill, borderWidth: stroke, justifyContent: 'center' },
  pillSlim: { paddingHorizontal: 10 },
  pillText: { fontFamily: font.bold, fontSize: 14 },
  round: { width: 38, height: 38, borderRadius: 19, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', gap: 6, marginBottom: 4 },
  head: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, borderRadius: 10, padding: 4, gap: 3, minWidth: 0 },
  cellHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  slotHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cellNum: { fontFamily: font.bold, fontSize: 14 },
  chip: { borderRadius: 5, paddingHorizontal: 4, paddingVertical: 1 },
  chipText: { fontFamily: font.bold, fontSize: 11.5 },
  more: { fontFamily: font.medium, fontSize: 12 },
  nothing: { flex: 1, fontFamily: font.medium, fontSize: 16 },
  slim: { paddingHorizontal: 4 },
  slimText: { fontSize: 12.5, lineHeight: 16 },
  slotDay: { marginBottom: 4 },
  slotPlus: { fontFamily: font.bold, fontSize: 20, lineHeight: 22 },
  weekCol: { flex: 1, minHeight: 380, borderRadius: 12, padding: 8, gap: 4, minWidth: 0 },
  weekRow: { borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12, gap: 5, marginBottom: 8 },
  weekItem: { borderLeftWidth: 4, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 6 },
  weekText: { fontFamily: font.bold, fontSize: 15, lineHeight: 19 },
  weekTime: { fontFamily: font.mono, fontSize: 12, marginTop: 1 },
  dayBar: { borderWidth: stroke, borderRadius: radius.md, paddingHorizontal: 12, paddingBottom: 10, marginBottom: 6 },
  dayHead: { paddingTop: 6, paddingBottom: 4 },
  grab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: 6, opacity: 0.6 },
  dayTask: { flex: 1, fontFamily: font.bold, fontSize: 15 },
  breakUp: { alignSelf: 'flex-start', borderWidth: stroke, borderRadius: radius.pill, minHeight: 38, paddingHorizontal: 14, justifyContent: 'center', marginTop: 8 },
  breakText: { fontFamily: font.bold, fontSize: 13 },
  dayInput: { flex: 1, minWidth: 0, height: 42, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 14, fontFamily: font.medium, fontSize: 16, backgroundColor: '#FFFFFF', color: '#111111' },
  plus: { fontFamily: font.black, fontSize: 22, lineHeight: 24 },
  hint: { fontFamily: font.medium, fontSize: 14, marginBottom: 8 },
  mini: { borderTopWidth: 1.5, marginTop: 14, paddingTop: 10 },
  miniOpen: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  miniHead: { flex: 1, textAlign: 'center', fontFamily: font.mono, fontSize: 10, marginTop: 6 },
  miniDay: { flex: 1, alignItems: 'center', borderRadius: 7, paddingVertical: 2 },
  miniNum: { fontFamily: font.bold, fontSize: 11 },
  dots: { flexDirection: 'row', gap: 2, height: 5, justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3 },
  openCal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, borderRadius: radius.pill, borderWidth: stroke, marginTop: 3, marginBottom: 8 },
  agendaSlot: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, marginBottom: 7 },
  agendaRule: { borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, paddingHorizontal: 2, marginBottom: 0 },
  agendaDay: { fontFamily: font.black, fontSize: 14 },
  agendaTime: { fontFamily: font.mono, fontSize: 12 },
  strip: { borderTopWidth: 1.5, paddingTop: 10, marginTop: 14 },
  stripV: { alignItems: 'center' },
  stripDay: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 6, paddingVertical: 2, minWidth: 22 },
  stripText: { fontFamily: font.mono, fontSize: 10 },
});
