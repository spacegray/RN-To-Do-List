import { useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { create } from 'zustand';
import { Bouncy } from './Bouncy';
import { DayField } from './DayField';
import { SheetFrame } from './Shelf';
import { addDays, dayKey, startOfDay } from '../lib/calendar';
import { readTime, sayTime, suggestTimes } from '../lib/times';
import { useNow } from '../lib/useNow';
import { useTasks, type Task } from '../store/tasks';
import { useUI } from '../store/ui';
import { themed } from '../theme/styles';
import { font, radius, stroke, type } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/** A task's day and time. Everything saves as it's picked. */
export function DueEditor({ task }: { task: Task }) {
  const c = useTheme();
  const now = useNow();
  const today = startOfDay(now);
  const day = task.due ? startOfDay(task.due) : null;
  const minutes = task.due ? new Date(task.due).getHours() * 60 + new Date(task.due).getMinutes() : null;
  const [typed, setTyped] = useState<string | null>(null); // null while the box isn't being written in
  const [bad, setBad] = useState(false);

  const save = (d: number, m: number) => {
    const at = new Date(d); at.setHours(Math.floor(m / 60), m % 60, 0, 0);
    if (at.getTime() !== task.due) useTasks.getState().setDue(new Map([[task.id, at.getTime()]]));
  };
  const setDay = (d: number) => save(d, minutes ?? 540);
  const setTime = (m: number) => { setBad(false); setTyped(null); save(day ?? today, m); };
  /** "7" counts too: it takes the first suggestion */
  const read = (s: string) => readTime(s) ?? readTime(suggestTimes(s)[0] ?? '');
  const leave = () => {
    if (typed === null) return;
    if (!typed.trim()) { setTyped(null); setBad(false); return; }
    const m = read(typed);
    if (m === null) setBad(true); else setTime(m);
  };
  const times = typed === null ? [] : suggestTimes(typed);
  const chip = (label: string, on: boolean, run: () => void) => (
    <Bouncy key={label} accessibilityRole="button" aria-pressed={on} onPress={run} style={[styles.chip, { borderColor: c.edge, backgroundColor: on ? c.tab : c.card }]}>
      <Text style={[styles.chipText, { color: on ? c.onTab : c.ink }]}>{label}</Text>
    </Bouncy>
  );
  return (
    <View style={{ gap: 8 }}>
      <View style={styles.row}>
        {chip('Today', day !== null && dayKey(day) === dayKey(today), () => setDay(today))}
        {chip('Tomorrow', day !== null && dayKey(day) === dayKey(addDays(today, 1)), () => setDay(addDays(today, 1)))}
        {task.due ? chip('No date', false, () => { setTyped(null); setBad(false); useTasks.getState().setDue(new Map([[task.id, null]])); }) : null}
      </View>
      <View style={styles.row}>
        <DayField day={day ?? today} onDay={setDay} />
        <TextInput
          value={typed ?? (minutes === null ? '' : sayTime(minutes))}
          onChangeText={(v) => { setBad(false); setTyped(v); }}
          onFocus={() => setTyped('')}
          onBlur={leave}
          onSubmitEditing={leave}
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          autoComplete="off"
          placeholder={minutes === null ? 'Time' : sayTime(minutes)}
          placeholderTextColor={c.muted}
          accessibilityLabel="Time"
          aria-invalid={bad}
          style={[styles.time, { color: c.ink, borderColor: bad ? c.danger : c.edge, backgroundColor: c.card }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
        />
      </View>
      {times.length ? (
        // pressing one must not take the cursor out of the box first, or it would be gone before the tap lands
        <View accessibilityLabel="Suggested times" style={styles.row} {...(Platform.OS === 'web' ? { onMouseDown: (e: { preventDefault(): void }) => e.preventDefault() } : null)}>
          {times.map((t) => chip(t, false, () => setTime(readTime(t)!)))}
        </View>
      ) : null}
      {bad ? <Text accessibilityLiveRegion="polite" style={[type.small, { color: c.danger }]}>Try a time like 7:30 pm.</Text> : null}
    </View>
  );
}

/** Day and time over the page, for wherever a task has no room for them. */
export const useDueSheet = create<{ id: string | null }>()(() => ({ id: null }));
export const openDue = (id: string) => {
  useUI.getState().hideToast(); // a message would sit on top of the sheet
  useDueSheet.setState({ id });
};

/** Rendered once at the app root. */
export function DueSheetHost() {
  const c = useTheme();
  const id = useDueSheet((s) => s.id);
  const task = useTasks((s) => s.tasks.find((t) => t.id === id));
  if (!task) return null;
  const close = () => useDueSheet.setState({ id: null });
  return (
    <SheetFrame title="Day and time" onClose={close}>
      <Text style={[type.entry, { color: c.ink, marginBottom: 12 }]} numberOfLines={2}>{task.title}</Text>
      <DueEditor key={task.id} task={task} />
      <Bouncy accessibilityRole="button" onPress={close} style={[styles.done, { borderColor: c.edge, backgroundColor: c.lime }]}><Text style={[styles.doneText, { color: c.onLime }]}>Done</Text></Bouncy>
    </SheetFrame>
  );
}

const styles = themed({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chip: { minHeight: 38, paddingHorizontal: 12, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  chipText: { fontFamily: font.bold, fontSize: 13 },
  time: { width: 116, height: 42, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 14, fontFamily: font.medium, fontSize: 16 },
  done: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 22, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center', marginTop: 18, marginBottom: 6 },
  doneText: { fontFamily: font.bold, fontSize: 15 },
});
