import { useMemo, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { create } from 'zustand';
import { Bouncy } from './Bouncy';
import { SheetFrame } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke, type } from '../theme/tokens';
import { themed } from '../theme/styles';
import { addDays, addMonths, byDay, dayKey, monthGrid, startOfDay } from '../lib/calendar';
import { DAILY, MAX_DAYS, daysBetween, firstDay, guessMinutes, isWeekend, plannedDue, planDays, sayMinutes, stepMinutes } from '../lib/planner';
import { useNow } from '../lib/useNow';
import { useLists } from '../store/lists';
import { useTasks, visibleTasks, type Task } from '../store/tasks';
import { useUI } from '../store/ui';
import { play } from '../lib/sounds';

/*
 * "Plan for me": pick a finish date, correct the time guesses, and get a suggested day for each task on a list that has
 * no date. It's a draft until "Add to my calendar", and one Undo takes it all back.
 */
export const usePlanSheet = create<{ listId: string | null }>(() => ({ listId: null }));
export const openPlan = (listId: string) => usePlanSheet.setState({ listId });
export const closePlan = () => usePlanSheet.setState({ listId: null });

/** What a plan can cover: open tasks with no date. */
export const undated = (t: Task) => !t.done && t.due == null;

const TWO_PANES = 1000;
const short = (day: number) => new Date(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/** Saves the plan, and returns its undo. */
function schedule(at: Record<string, number>) {
  const now = Date.now();
  return useTasks.getState().setDue(new Map(Object.entries(at).map(([id, day]) => [id, plannedDue(day, now)])));
}

function PlanSheet({ listId, now }: { listId: string; now: number }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const both = width >= TWO_PANES;
  const list = useLists((s) => s.lists.find((l) => l.id === listId));
  const lists = useLists((s) => s.lists);
  const all = useTasks((s) => s.tasks);
  const first = firstDay(now);
  const today = startOfDay(now);
  const [end, setEnd] = useState(() => addDays(first, 7));
  const [picking, setPicking] = useState(false);
  const [month, setMonth] = useState(end);
  const [limit, setLimit] = useState(60);
  const [weekends, setWeekends] = useState(true);
  const [fixed, setFixed] = useState<Record<string, number>>({}); // times people corrected
  const [pins, setPins] = useState<Record<string, number>>({}); // tasks people moved, before the last change of limits
  const [moves, setMoves] = useState<Record<string, number>>({}); // moved since: only that task moves, the rest stay put
  const [picked, setPicked] = useState<string | null>(null);
  const [step, setStep] = useState<'limits' | 'draft'>('limits');

  const tasks = useMemo(() => visibleTasks(all.filter((t) => t.listId === listId && undated(t)), 'all', now, list?.sortMode), [all, listId, now, list?.sortMode]);
  const minutes = useMemo(() => Object.fromEntries(tasks.map((t) => [t.id, fixed[t.id] ?? guessMinutes(t.title)])), [tasks, fixed]);
  const booked = useMemo(() => {
    const active = new Set(lists.filter((l) => l.archivedAt == null).map((l) => l.id));
    return byDay(all.filter((t) => !t.done && active.has(t.listId)));
  }, [all, lists]);
  const days = useMemo(() => daysBetween(first, end), [first, end]);
  const plan = useMemo(() => planDays(
    tasks.map((t) => ({ id: t.id, minutes: minutes[t.id] })),
    days.map((day) => ({ day, busy: (booked.get(dayKey(day)) ?? []).reduce((a, t) => a + guessMinutes(t.title), 0), open: weekends || !isWeekend(day) })),
    limit, pins,
  ), [tasks, minutes, days, booked, weekends, limit, pins]);

  const at: Record<string, number> = { ...plan.at };
  for (const [id, day] of Object.entries(moves)) if (id in minutes) at[id] = day;
  const over = tasks.filter((t) => !(t.id in at));
  const count = tasks.length - over.length;
  const moved = Object.keys({ ...pins, ...moves }).length > 0;
  const onDay = new Map<number, Task[]>();
  for (const t of tasks) if (t.id in at) onDay.set(at[t.id], [...(onDay.get(at[t.id]) ?? []), t]);

  /** A new limit makes a new plan, keeping what people moved (if its day is still in it). */
  const change = (run: () => void, last = end) => {
    setPins(Object.fromEntries(Object.entries({ ...pins, ...moves }).filter(([, day]) => day <= last)));
    setMoves({}); setPicked(null); run();
  };
  const finish = (day: number) => change(() => { setEnd(day); setPicking(false); }, day);

  const add = () => {
    const undo = schedule(at);
    const start = Math.min(...Object.values(at));
    closePlan();
    play('add');
    useUI.getState().openCalendar('week', start, null);
    useUI.getState().showToast({ message: `Added ${count} ${count === 1 ? 'task' : 'tasks'} to your calendar`, stay: true, action: { label: 'Undo', run: undo } });
  };

  const chip = (label: string, on: boolean, press: () => void, role: 'radio' | 'checkbox' | 'button' = 'radio') => (
    <Bouncy key={label} accessibilityRole={role} accessibilityLabel={label} {...(role === 'button' ? { 'aria-expanded': on } : { 'aria-checked': on })} onPress={press}
      style={[styles.chip, { borderColor: c.edge, backgroundColor: on ? c.tab : c.card }]}>
      <Text style={[styles.bold, { color: on ? c.onTab : c.ink }]}>{label}</Text>
    </Bouncy>
  );
  const label = (text: string) => <Text style={[type.label, styles.label, { color: c.muted }]}>{text}</Text>;

  const soon = [3, 7, 14].map((n) => addDays(first, n));
  const lastDay = addDays(today, MAX_DAYS);
  const total = tasks.reduce((a, t) => a + minutes[t.id], 0);
  const limits = (
    <View style={both ? styles.left : null}>
      {label('Finish by')}
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Finish by">
        {soon.map((d) => chip(short(d), end === d, () => finish(d)))}
        {soon.includes(end) ? null : chip(short(end), true, () => setPicking(!picking))}
        {chip('Pick a date', picking, () => { setMonth(end); setPicking(!picking); }, 'button')}
      </View>
      {picking ? (
        <View style={[styles.box, { borderColor: c.edge, backgroundColor: c.card }]}>
          <View style={styles.monthHead}>
            <Bouncy accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => { if (addMonths(month, 0) > today) setMonth(addMonths(month, -1)); }} style={styles.square}>
              <Text style={[styles.sign, { color: addMonths(month, 0) > today ? c.ink : c.muted }]}>‹</Text>
            </Bouncy>
            <Text style={[styles.bold, { color: c.ink }]}>{new Date(month).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Text>
            <Bouncy accessibilityRole="button" accessibilityLabel="Next month" onPress={() => { if (addMonths(month, 1) <= lastDay) setMonth(addMonths(month, 1)); }} style={styles.square}>
              <Text style={[styles.sign, { color: addMonths(month, 1) <= lastDay ? c.ink : c.muted }]}>›</Text>
            </Bouncy>
          </View>
          <View style={styles.week} aria-hidden>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <Text key={i} style={[styles.cell, styles.mono, { color: c.muted }]}>{d}</Text>)}</View>
          {monthGrid(month).map((w) => (
            <View key={w[0].day} style={styles.week}>
              {w.map(({ day, inMonth }) => {
                const ok = inMonth && day >= first && day <= lastDay;
                const on = inMonth && day === end;
                return ok ? (
                  <Bouncy key={day} accessibilityRole="button" accessibilityLabel={`Finish by ${short(day)}`} aria-selected={on} onPress={() => finish(day)}
                    style={[styles.cellBox, styles.cellBtn, on && { backgroundColor: c.tab }]}>
                    <Text style={[styles.bold, { color: on ? c.onTab : c.ink }]}>{new Date(day).getDate()}</Text>
                  </Bouncy>
                ) : <View key={day} style={[styles.cellBox, styles.cellBtn]}>{inMonth ? <Text style={[styles.words, { color: c.muted }]}>{new Date(day).getDate()}</Text> : null}</View>;
              })}
            </View>
          ))}
        </View>
      ) : null}
      {label('Most time in a day')}
      <View style={styles.chips}>
        {DAILY.map((m) => chip(sayMinutes(m), limit === m, () => change(() => setLimit(m))))}
        {chip(weekends ? '✓ Weekends' : 'Weekends', weekends, () => change(() => setWeekends(!weekends)), 'checkbox')}
      </View>
      {label(`Time guesses · ${sayMinutes(total)} in all`)}
      {tasks.map((t) => (
        <View key={t.id} style={[styles.guess, { borderColor: c.rule }]}>
          <Text style={[styles.words, styles.grow, { color: c.ink }]} numberOfLines={2}>{t.title}</Text>
          {([-1, 1] as const).map((by) => {
            const btn = (
              <Bouncy key={by} accessibilityRole="button" accessibilityLabel={`${by > 0 ? 'More' : 'Less'} time for ${t.title}, now ${sayMinutes(minutes[t.id])}`}
                onPress={() => { const m = stepMinutes(minutes[t.id], by); change(() => setFixed({ ...fixed, [t.id]: m })); }} style={styles.square}>
                <Text style={[styles.sign, { color: c.ink }]}>{by > 0 ? '+' : '−'}</Text>
              </Bouncy>
            );
            return by > 0 ? btn : [btn, <Text key="m" style={[styles.mono, styles.time, { color: c.ink }]}>{sayMinutes(minutes[t.id])}</Text>];
          })}
        </View>
      ))}
    </View>
  );

  const pickedTask = tasks.find((t) => t.id === picked);
  const tile = (t: Task) => {
    const on = picked === t.id;
    return (
      <Bouncy key={t.id} accessibilityRole="button" aria-pressed={on} accessibilityLabel={`${t.title}, ${sayMinutes(minutes[t.id])}. ${on ? 'Now choose a day' : 'Move to another day'}`} onPress={() => setPicked(on ? null : t.id)}
        style={[styles.tile, { borderColor: c.violet, backgroundColor: on ? c.violet : c.card }]}>
        <Text style={[styles.bold, { color: on ? c.onViolet : c.ink }]}>{t.title}</Text>
        <Text style={[styles.mono, { color: on ? c.onViolet : c.muted }]}>{sayMinutes(minutes[t.id])}</Text>
      </Bouncy>
    );
  };
  // long plans show only the days in use, until a task is picked and could go to any of them
  const trim = days.length > 15 && !pickedTask;
  const shown = trim ? days.filter((d) => onDay.has(d) || booked.has(dayKey(d))) : days;
  const draft = (
    <View style={both ? styles.right : null}>
      <Text style={[styles.words, styles.hint, { color: c.muted }]} accessibilityLiveRegion="polite">
        {pickedTask ? `Choose a day for "${pickedTask.title}".` : 'Nothing changes until you add it. Tap a task to move it to another day.'}
      </Text>
      {over.length ? (
        <View style={[styles.box, { borderColor: c.danger, backgroundColor: c.card }]}>
          <Text style={[styles.bold, { color: c.danger }]} accessibilityLiveRegion="polite">{over.length === 1 ? "1 task doesn't fit" : `${over.length} tasks don't fit`}</Text>
          <Text style={[styles.words, styles.hint, { color: c.ink }]}>Finish later, allow more time in a day, or tap one and choose a day yourself.</Text>
          <View style={styles.tiles}>{over.map(tile)}</View>
        </View>
      ) : null}
      <View style={both ? styles.grid : null}>
        {shown.map((day) => {
          const old = booked.get(dayKey(day)) ?? [];
          const mine = onDay.get(day) ?? [];
          const sum = [...old.map((t) => guessMinutes(t.title)), ...mine.map((t) => minutes[t.id])].reduce((a, b) => a + b, 0);
          const free = !old.length && !mine.length;
          const name = day === today ? 'Today' : short(day);
          return (
            <View key={day} style={[styles.day, both ? styles.dayWide : styles.dayRow, { borderColor: free ? c.muted : c.edge, backgroundColor: free ? 'transparent' : c.card }, free && styles.free]}>
              <View style={styles.dayHead}>
                <Text style={[styles.bold, { color: c.ink }]}>{name}</Text>
                <Text style={[styles.mono, { color: c.muted }]}>{sum ? sayMinutes(sum) : 'Free'}</Text>
              </View>
              {old.map((t) => <Text key={t.id} style={[styles.old, { color: c.muted, backgroundColor: c.cardAlt }]} numberOfLines={2}>{t.title}</Text>)}
              {mine.map(tile)}
              {pickedTask && at[pickedTask.id] !== day ? (
                <Bouncy accessibilityRole="button" accessibilityLabel={`Move ${pickedTask.title} to ${name}`} onPress={() => { setMoves({ ...moves, [pickedTask.id]: day }); setPicked(null); }}
                  style={[styles.here, { borderColor: c.edge, backgroundColor: c.lime }]}>
                  <Text style={[styles.bold, { color: c.onLime }]}>Move here</Text>
                </Bouncy>
              ) : null}
            </View>
          );
        })}
      </View>
      {trim ? <Text style={[styles.words, styles.hint, { color: c.muted }]}>Free days are hidden. Tap a task to see them.</Text> : null}
    </View>
  );

  const button = (text: string, press: () => void, main = false, off = false) => (
    <Bouncy key={text} accessibilityRole="button" aria-disabled={off} onPress={() => { if (!off) press(); }}
      style={[styles.button, main && styles.main, { borderColor: c.edge, backgroundColor: main ? c.lime : c.card, opacity: off ? 0.5 : 1 }]}>
      <Text style={[styles.bold, { color: main ? c.onLime : c.ink }]}>{text}</Text>
    </Bouncy>
  );
  const drafting = both || step === 'draft';
  const footer = !tasks.length ? null : (
    <View style={styles.footer}>
      {!both && drafting ? button('Back', () => { setPicked(null); setStep('limits'); }) : null}
      {drafting && moved ? button('Undo moves', () => { setPins({}); setMoves({}); setPicked(null); }) : null}
      {drafting ? button(count ? `Add ${count} to my calendar` : 'Nothing fits yet', add, true, !count) : button('See my plan', () => setStep('draft'), true)}
    </View>
  );

  return (
    <SheetFrame page={both ? 'both' : step} title={!both && drafting ? 'A suggested plan' : 'Plan for me'} onClose={closePlan} wide={both} tall footer={footer}>
      <Text style={[type.small, { color: c.muted }]}>{list?.name} · {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} with no date</Text>
      {!tasks.length ? <Text style={[styles.words, styles.hint, { color: c.ink }]}>Every task on this list has a date or is done.</Text>
        : both ? <View style={styles.panes}>{limits}{draft}</View> : drafting ? draft : limits}
    </SheetFrame>
  );
}

/** Rendered once at the app root. A new day starts a new plan, so nothing lands on a day that has passed. */
export function PlanSheetHost() {
  const listId = usePlanSheet((s) => s.listId);
  return listId ? <Fresh key={listId} listId={listId} /> : null;
}
function Fresh({ listId }: { listId: string }) {
  const now = useNow(60000);
  const first = firstDay(now);
  // the time only matters when the first day changes, so the plan doesn't redraw every minute
  const [opened, setOpened] = useState({ first, now });
  if (opened.first !== first) setOpened({ first, now });
  return <PlanSheet key={opened.first} listId={listId} now={opened.now} />;
}

const styles = themed({
  panes: { flexDirection: 'row', gap: 24, alignItems: 'flex-start' },
  left: { width: 360 },
  right: { flex: 1, paddingTop: 10 },
  label: { marginTop: 16, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  bold: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  words: { flexShrink: 1, fontFamily: font.medium, fontSize: 15, lineHeight: 20 },
  mono: { fontFamily: font.mono, fontSize: 13, lineHeight: 18 },
  grow: { flexGrow: 1, flexBasis: 0 },
  hint: { marginTop: 8, marginBottom: 10 },
  guess: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, borderTopWidth: 1 },
  square: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sign: { fontFamily: font.bold, fontSize: 22, lineHeight: 28 },
  time: { width: 76, textAlign: 'center' },
  box: { borderWidth: stroke, borderRadius: radius.md, padding: 12, marginTop: 10, marginBottom: 6 },
  monthHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  week: { flexDirection: 'row' },
  cell: { flex: 1, textAlign: 'center' },
  cellBox: { flex: 1 },
  cellBtn: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  tiles: { gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  day: { borderWidth: stroke, borderRadius: radius.md, padding: 10, gap: 6 },
  dayWide: { flexGrow: 1, flexBasis: 170, maxWidth: 260, minHeight: 130 },
  dayRow: { marginBottom: 8 },
  free: { borderStyle: 'dashed' },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 },
  old: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, borderRadius: 9, paddingVertical: 6, paddingHorizontal: 9, overflow: 'hidden' },
  tile: { minHeight: 44, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 9, paddingVertical: 6, paddingHorizontal: 9, justifyContent: 'center' },
  here: { minHeight: 44, borderWidth: stroke, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 12 },
  button: { minHeight: 48, paddingHorizontal: 16, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  main: { flexGrow: 1 },
});
