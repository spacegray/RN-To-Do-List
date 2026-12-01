import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Bouncy } from './Bouncy';
import { CalendarIcon, Chevron, Close, Expand } from './Icons';
import { ListDot } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, listSwatch, radius, stroke, type } from '../theme/tokens';
import { useTasks, type Task } from '../store/tasks';
import { useLists, selectCurrent } from '../store/lists';
import { useUI } from '../store/ui';
import { addDays, addMonths, byDay, dayKey, dueOnDay, monthGrid, startOfDay, weekDays } from '../lib/calendar';
import { formatDue, splitTasks, isItemList } from '../lib/parseTask';
import { useNow } from '../lib/useNow';

/*
 * Calendar views of due tasks from every active list, in list colours: a mini month for the shelf, a month and a week
 * view for the middle pane, and a week agenda and strip for the right panel. Tasks without a due date don't show.
 */

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthName = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const dayName = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const time = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();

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
          style={[styles.miniOpen, { borderColor: c.edge }]}>
          <Expand size={12} color={c.ink} />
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
              <Pressable key={day} accessibilityRole="button" accessibilityLabel={`${dayName(day)}, ${due.length} due`}
                onPress={() => open('month', day, day)} style={[styles.miniDay, isToday && { backgroundColor: c.lime }]}>
                <Text style={[styles.miniNum, { color: isToday ? c.onAccent : c.ink, opacity: inMonth ? 1 : 0.35 }]}>{new Date(day).getDate()}</Text>
                <View style={styles.dots}>
                  {due.slice(0, 3).map((t) => <View key={t.id} style={[styles.dot, { backgroundColor: listSwatch(color(t), c.mode).fill }]} />)}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

// ---- Month and week views (middle pane) --------------------------------------------------------------------------

function Chip({ t, color, onOpen, compact }: { t: Task; color: string; onOpen: OpenTask; compact?: boolean }) {
  const c = useTheme();
  const sw = listSwatch(color, c.mode);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.title}, due ${formatDue(t.due!)}`} onPress={() => onOpen(t)}
      style={[compact ? styles.chip : styles.weekItem, compact ? { backgroundColor: sw.fill } : { borderLeftColor: sw.fill, backgroundColor: c.cardAlt }, t.done && { opacity: 0.5 }]}>
      <Text style={[compact ? styles.chipText : styles.weekText, { color: compact ? sw.ink : c.ink, textDecorationLine: t.done ? 'line-through' : 'none' }]} numberOfLines={compact ? 1 : 2}>
        {t.title}
      </Text>
      {compact ? null : <Text style={[styles.weekTime, { color: c.muted }]}>{time(t.due!)}</Text>}
    </Pressable>
  );
}

export function CalendarView({ onOpen }: { onOpen: OpenTask }) {
  const c = useTheme();
  const now = useNow();
  const { width } = useWindowDimensions();
  const narrow = width < 768;
  const view = useUI((s) => s.calendar) ?? 'month';
  const at = useUI((s) => s.calendarAt);
  const picked = useUI((s) => s.calendarDay);
  const { openCalendar, closeCalendar } = useUI.getState();
  const { days, color } = useDueTasks(true);
  const today = dayKey(now);

  const step = (n: number) => openCalendar(view, view === 'month' ? addMonths(at, n) : addDays(at, 7 * n));
  const pick = (day: number) => openCalendar(view, at, picked != null && dayKey(picked) === dayKey(day) ? null : day);
  const week = weekDays(at);
  const title = view === 'month' ? monthName(at) : `${dayName(week[0])} – ${dayName(week[6])}`;

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.row, { marginTop: 10, gap: 6, flexWrap: 'wrap' }]}>
        <CalendarIcon size={18} color={c.ink} />
        <Text style={[styles.title, { color: c.ink }]} accessibilityRole="header" numberOfLines={1}>{title}</Text>
        <Bouncy accessibilityRole="button" accessibilityLabel={view === 'month' ? 'Previous month' : 'Previous week'} onPress={() => step(-1)} style={[styles.round, { borderColor: c.edge, backgroundColor: c.card }]}><Chevron dir="left" size={14} color={c.ink} /></Bouncy>
        <Bouncy accessibilityRole="button" onPress={() => openCalendar(view, now, now)} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}><Text style={[styles.pillText, { color: c.ink }]}>Today</Text></Bouncy>
        <Bouncy accessibilityRole="button" accessibilityLabel={view === 'month' ? 'Next month' : 'Next week'} onPress={() => step(1)} style={[styles.round, { borderColor: c.edge, backgroundColor: c.card }]}><Chevron size={14} color={c.ink} /></Bouncy>
        <View style={{ flex: 1 }} />
        {(['month', 'week'] as const).map((v) => (
          <Bouncy key={v} accessibilityRole="radio" aria-checked={view === v} onPress={() => openCalendar(v)}
            style={[styles.pill, { borderColor: c.edge, backgroundColor: view === v ? c.ink : c.card }]}>
            <Text style={[styles.pillText, { color: view === v ? c.inverseInk : c.ink }]}>{v === 'month' ? 'Month' : 'Week'}</Text>
          </Bouncy>
        ))}
        <Bouncy accessibilityRole="button" accessibilityLabel="Close the calendar" onPress={closeCalendar} style={[styles.round, { borderColor: c.edge, backgroundColor: c.card }]}><Close size={14} color={c.ink} /></Bouncy>
      </View>

      <ScrollView style={{ flex: 1, marginTop: 12 }} contentContainerStyle={{ paddingBottom: 12 }}>
        {view === 'month' ? (
          <View>
            <View style={styles.week}>{WEEKDAYS.map((d) => <Text key={d} style={[type.label, styles.head, { color: c.muted }]}>{narrow ? d[0] : d}</Text>)}</View>
            {monthGrid(at).map((wk, w) => (
              <View key={w} style={styles.week}>
                {wk.map(({ day, inMonth }) => {
                  const due = days.get(dayKey(day)) ?? [];
                  const isToday = dayKey(day) === today;
                  const isPicked = picked != null && dayKey(picked) === dayKey(day);
                  return (
                    <Pressable key={day} accessibilityRole="button" accessibilityLabel={`${dayName(day)}, ${due.length} due`} aria-selected={isPicked}
                      onPress={() => pick(day)}
                      style={[styles.cell, { borderColor: isPicked ? c.violet : isToday ? c.lime : c.rule, backgroundColor: isPicked ? c.cardAlt : 'transparent', borderWidth: isPicked || isToday ? 2 : 1, minHeight: narrow ? 48 : 84 }]}>
                      <Text style={[styles.cellNum, { color: c.ink, opacity: inMonth ? 1 : 0.35 }]}>{new Date(day).getDate()}</Text>
                      {narrow ? (
                        <View style={styles.dots}>{due.slice(0, 4).map((t) => <View key={t.id} style={[styles.dot, { backgroundColor: listSwatch(color(t), c.mode).fill }]} />)}</View>
                      ) : (
                        <>
                          {due.slice(0, 3).map((t) => <Chip key={t.id} t={t} color={color(t)} onOpen={onOpen} compact />)}
                          {due.length > 3 ? <Text style={[styles.more, { color: c.muted }]}>+{due.length - 3} more</Text> : null}
                        </>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        ) : (
          <View style={narrow ? null : styles.week}>
            {week.map((day) => {
              const due = days.get(dayKey(day)) ?? [];
              const isToday = dayKey(day) === today;
              const isPicked = picked != null && dayKey(picked) === dayKey(day);
              return (
                <Pressable key={day} accessibilityRole="button" accessibilityLabel={`${dayName(day)}, ${due.length} due`} aria-selected={isPicked} onPress={() => pick(day)}
                  style={[narrow ? styles.weekRow : styles.weekCol, { borderColor: isPicked ? c.violet : isToday ? c.lime : c.rule, borderWidth: isPicked || isToday ? 2 : 1 }]}>
                  <Text style={[type.label, { color: isToday ? c.violet : c.muted, marginBottom: 4 }]}>{dayName(day)}</Text>
                  {due.map((t) => <Chip key={t.id} t={t} color={color(t)} onOpen={onOpen} />)}
                  {due.length ? null : <Text style={[styles.more, { color: c.muted }]}>Nothing due</Text>}
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
      {picked != null ? <DayBar day={picked} tasks={days.get(dayKey(picked)) ?? []} color={color} onOpen={onOpen} /> : (
        <Text style={[styles.hint, { color: c.muted }]}>Pick a day to see it and add tasks due then.</Text>
      )}
    </View>
  );
}

/** The picked day: its tasks, and a field to add tasks due that day to the open list. */
function DayBar({ day, tasks, color, onOpen }: { day: number; tasks: Task[]; color: (t: Task) => string; onOpen: OpenTask }) {
  const c = useTheme();
  const current = useLists(selectCurrent);
  const [text, setText] = useState('');
  const add = () => {
    if (!current) return;
    const pieces = splitTasks(text, { itemList: isItemList(current.name) });
    // read times and words like "5pm" against that day; anything without a time is due at 9 am
    const made = useTasks.getState().addMany(pieces, current.id, { now: new Date(startOfDay(day)), due: (p) => p ?? dueOnDay(day, null, false) });
    if (!made.length) return;
    setText('');
    useUI.getState().showToast({ message: `Added ${made.length === 1 ? `"${made[0].title}"` : `${made.length} tasks`} to ${current.name}, due ${dayName(day)}` });
  };
  return (
    <View style={[styles.dayBar, { borderColor: c.edge, backgroundColor: c.card }]}>
      <View style={styles.row}>
        <Text style={[type.title, { color: c.ink, flex: 1, fontSize: 17 }]}>{dayName(day)}</Text>
        <Text style={[type.label, { color: c.muted }]}>{tasks.length} due</Text>
      </View>
      {tasks.map((t) => (
        <Pressable key={t.id} accessibilityRole="button" onPress={() => onOpen(t)} style={[styles.row, { gap: 8, paddingVertical: 4 }]}>
          <ListDot color={color(t)} size={9} />
          <Text style={[styles.dayTask, { color: c.ink, textDecorationLine: t.done ? 'line-through' : 'none' }]} numberOfLines={1}>{t.title}</Text>
          <Text style={[type.label, { color: c.muted, textTransform: 'none' }]}>{time(t.due!)}</Text>
        </Pressable>
      ))}
      <View style={[styles.row, { gap: 6, marginTop: 8 }]}>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={add} blurOnSubmit={false} submitBehavior="submit"
          placeholder={`Add to ${current?.name ?? 'this list'} on ${dayName(day)}… "dentist 2pm"`} placeholderTextColor="#6E6B78"
          accessibilityLabel={`New task due ${dayName(day)}`}
          style={[styles.dayInput, { borderColor: c.edge }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
        <Bouncy accessibilityRole="button" accessibilityLabel="Add" onPress={add} style={[styles.round, { borderColor: c.edge, backgroundColor: c.coral, width: 38, height: 38 }]}>
          <Text style={[styles.plus, { color: c.onAccent }]}>+</Text>
        </Bouncy>
      </View>
    </View>
  );
}

// ---- Right panel: the week ahead ---------------------------------------------------------------------------------

/** Overdue, then today and the next 6 days, open tasks only. */
export function WeekAgenda({ onOpen }: { onOpen: OpenTask }) {
  const c = useTheme();
  const now = useNow();
  const { days, color } = useDueTasks(false);
  const today = startOfDay(now);
  const overdue = [...days.entries()].filter(([k]) => k < dayKey(today)).flatMap(([, ts]) => ts);
  const ahead = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const group = (label: string, ts: Task[], hot = false) => (
    <View key={label} style={{ marginBottom: 10 }}>
      <Text style={[styles.agendaDay, { color: hot ? c.danger : label === 'Today' ? c.violet : c.muted }]}>{label}</Text>
      {ts.length ? ts.map((t) => (
        <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`${t.title}, ${formatDue(t.due!)}`} onPress={() => onOpen(t)} style={[styles.row, { gap: 7, paddingVertical: 3 }]}>
          <ListDot color={color(t)} size={9} />
          <Text style={[styles.dayTask, { color: c.ink }]} numberOfLines={1}>{t.title}</Text>
          <Text style={[styles.agendaTime, { color: c.muted }]}>{time(t.due!)}</Text>
        </Pressable>
      )) : <Text style={[styles.more, { color: c.muted }]}>Nothing due</Text>}
    </View>
  );
  return (
    <ScrollView showsVerticalScrollIndicator={false}>
      {overdue.length ? group('Overdue', overdue, true) : null}
      {ahead.map((d, i) => group(i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayName(d), days.get(dayKey(d)) ?? []))}
    </ScrollView>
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


const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  title: { fontFamily: font.black, fontSize: 24, letterSpacing: -0.5, flexShrink: 1 },
  pill: { minHeight: 32, paddingHorizontal: 11, borderRadius: radius.pill, borderWidth: stroke, justifyContent: 'center' },
  pillText: { fontFamily: font.bold, fontSize: 12 },
  round: { width: 32, height: 32, borderRadius: 16, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  head: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, borderRadius: 10, padding: 4, gap: 3, minWidth: 0 },
  cellNum: { fontFamily: font.bold, fontSize: 12 },
  chip: { borderRadius: 5, paddingHorizontal: 4, paddingVertical: 1 },
  chipText: { fontFamily: font.bold, fontSize: 10 },
  more: { fontFamily: font.medium, fontSize: 11 },
  weekCol: { flex: 1, minHeight: 260, borderRadius: 12, padding: 6, gap: 4, minWidth: 0 },
  weekRow: { borderRadius: 12, padding: 8, gap: 4, marginBottom: 6 },
  weekItem: { borderLeftWidth: 4, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 4 },
  weekText: { fontFamily: font.bold, fontSize: 11 },
  weekTime: { fontFamily: font.mono, fontSize: 9, marginTop: 1 },
  dayBar: { borderWidth: stroke, borderRadius: radius.md, padding: 12, marginBottom: 6 },
  dayTask: { flex: 1, fontFamily: font.bold, fontSize: 13 },
  dayInput: { flex: 1, height: 40, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 14, fontFamily: font.medium, fontSize: 14, backgroundColor: '#FFFFFF', color: '#111111' },
  plus: { fontFamily: font.black, fontSize: 22, lineHeight: 24 },
  hint: { fontFamily: font.medium, fontSize: 12, marginBottom: 8 },
  mini: { borderTopWidth: 1.5, marginTop: 14, paddingTop: 10 },
  miniOpen: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  miniHead: { flex: 1, textAlign: 'center', fontFamily: font.mono, fontSize: 10, marginTop: 6 },
  miniDay: { flex: 1, alignItems: 'center', borderRadius: 7, paddingVertical: 2 },
  miniNum: { fontFamily: font.bold, fontSize: 11 },
  dots: { flexDirection: 'row', gap: 2, height: 5, justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3 },
  agendaDay: { fontFamily: font.black, fontSize: 12, marginBottom: 2 },
  agendaTime: { fontFamily: font.mono, fontSize: 10 },
  strip: { borderTopWidth: 1.5, paddingTop: 10, marginTop: 14 },
  stripV: { alignItems: 'center' },
  stripDay: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 6, paddingVertical: 2, minWidth: 22 },
  stripText: { fontFamily: font.mono, fontSize: 10 },
});
