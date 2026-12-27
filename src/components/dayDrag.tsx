import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type HostInstance, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Keyframe, FadeIn, makeMutable, useAnimatedStyle } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { create } from 'zustand';
import { Grip } from './Icons';
import { dayKey, dueOnDay } from '../lib/calendar';
import { formatDue } from '../lib/parseTask';
import { swiping } from '../lib/swipeGuard';
import { useTasks, type Task } from '../store/tasks';
import { useUI } from '../store/ui';
import { play } from '../lib/sounds';
import { hardShadow, themed } from '../theme/styles';
import { font, listSwatch, stroke } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/*
 * Dragging a task from one day to another in the calendar. Every day on screen (month, week, your week, the small month)
 * registers as a spot; the one under the pointer lights up, and dropping there keeps the time and changes the day.
 * With a mouse the whole task drags. On touch screens it has a grip, so swiping over tasks still scrolls.
 * Keyboards and screen readers change the day in the task's details (DueEditor).
 */

type Rect = { x: number; y: number; w: number; h: number };
type State = { task: Task | null; color: string; over: string | null; landed: string | null };
export const useDayDrag = create<State>()(() => ({ task: null, color: 'violet', over: null, landed: null }));

const spots = new Map<string, { day: number; area: string; node: HostInstance }>();
const areas = new Map<string, HostInstance>();
let rects: { day: number; area: string; r: Rect }[] = [];
const areaRects = new Map<string, Rect>();
let measuredAt = 0;

/** Ref callback for a day that a task can be dropped on. */
export const daySpot = (area: string, day: number) => (node: HostInstance | null) => {
  const key = `${area}:${day}`;
  if (node) spots.set(key, { day, area, node }); else spots.delete(key);
};
/** Ref callback for the scrolling part those days sit in: a day scrolled out of it can't be dropped on. */
export const dayArea = (area: string) => (node: HostInstance | null) => { if (node) areas.set(area, node); else areas.delete(area); };

function measure() {
  measuredAt = Date.now();
  // the answers come a moment later, so the last ones stay in use until then: a drop in between must still land
  const found: typeof rects = [];
  for (const [area, node] of areas) node.measureInWindow?.((x, y, w, h) => { areaRects.set(area, { x, y, w, h }); });
  const all = [...spots.values()];
  let waiting = all.length;
  for (const { day, area, node } of all) {
    node.measureInWindow((x, y, w, h) => {
      if (w && h) found.push({ day, area, r: { x, y, w, h } });
      if (--waiting === 0) rects = found;
    });
  }
}
const inside = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
function dayAt(x: number, y: number): number | null {
  const hit = rects.find((s) => inside(s.r, x, y) && (!areaRects.has(s.area) || inside(areaRects.get(s.area)!, x, y)));
  return hit?.day ?? null;
}

const px = makeMutable(0);
const py = makeMutable(0);

/** Gives a task a new day and keeps its time, with Undo. */
export function moveToDay(task: Task, day: number) {
  if (!task.due || dayKey(task.due) === dayKey(day)) return;
  const due = dueOnDay(day, task.due, true);
  const undo = useTasks.getState().setDue(new Map([[task.id, due]]));
  const landed = dayKey(day);
  useDayDrag.setState({ landed });
  setTimeout(() => { if (useDayDrag.getState().landed === landed) useDayDrag.setState({ landed: null }); }, 900);
  play('drop');
  useUI.getState().showToast({ message: `“${task.title}” moved to ${formatDue(due)}`, action: { label: 'Undo', run: undo } });
}

const start = (task: Task, color: string, x: number, y: number) => {
  swiping(true); // the click that ends a drag must not open the task
  rects = [];
  measure();
  useDayDrag.setState({ task, color, over: null, landed: null });
  move(x, y);
};
const move = (x: number, y: number) => {
  if (!useDayDrag.getState().task) return;
  if (Date.now() - measuredAt > 250) measure(); // the page may have scrolled under the pointer
  const day = dayAt(x, y);
  const over = day === null ? null : dayKey(day);
  if (useDayDrag.getState().over !== over) useDayDrag.setState({ over });
};
const drop = (x: number, y: number) => {
  const { task } = useDayDrag.getState();
  const day = dayAt(x, y);
  useDayDrag.setState({ task: null, over: null });
  if (task && day !== null) moveToDay(task, day);
};
const finish = () => { swiping(false); if (useDayDrag.getState().task) useDayDrag.setState({ task: null, over: null }); };

/** A finger, not a mouse: tasks get a grip to drag by. */
const touch = Platform.OS !== 'web' || (typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches);

/** Makes a task in the calendar draggable. `small`: no room for a grip, so on touch screens the whole chip drags. */
export function DragTask({ task, color, small = false, style, children }: { task: Task; color: string; small?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const c = useTheme();
  const lifted = useDayDrag((s) => s.task?.id === task.id);
  if (task.done) return <View style={style}>{children}</View>;
  const pan = Gesture.Pan().minDistance(6)
    .onStart((e) => { px.set(e.absoluteX); py.set(e.absoluteY); scheduleOnRN(start, task, color, e.absoluteX, e.absoluteY); })
    .onUpdate((e) => { px.set(e.absoluteX); py.set(e.absoluteY); scheduleOnRN(move, e.absoluteX, e.absoluteY); })
    .onEnd((e, ok) => { if (ok) scheduleOnRN(drop, e.absoluteX, e.absoluteY); })
    .onFinalize(() => { scheduleOnRN(finish); });
  const faded = lifted && { opacity: 0.35 };
  if (touch && !small) {
    return (
      <View style={[style, styles.gripRow, faded]}>
        <View style={styles.fill}>{children}</View>
        <GestureDetector gesture={pan} touchAction="none">
          <View collapsable={false} aria-hidden style={styles.grip}><Grip size={15} color={c.muted} /></View>
        </GestureDetector>
      </View>
    );
  }
  return (
    <GestureDetector gesture={pan} touchAction={touch ? 'none' : 'pan-y'}>
      <View collapsable={false} style={[style, faded, Platform.OS === 'web' && ({ cursor: 'grab' } as object)]}>{children}</View>
    </GestureDetector>
  );
}

const pop = new Keyframe({ 0: { opacity: 1, transform: [{ scale: 0.92 }] }, 40: { opacity: 1, transform: [{ scale: 1.05 }] }, 100: { opacity: 0, transform: [{ scale: 1 }] } });

/** Inside a day: the highlight while a task hangs over it, and a flash where it lands. */
export function DayGlow({ day, radius = 10 }: { day: number; radius?: number }) {
  const c = useTheme();
  const key = dayKey(day);
  const over = useDayDrag((s) => s.over === key);
  const landed = useDayDrag((s) => s.landed === key);
  if (!over && !landed) return null;
  const look = [StyleSheet.absoluteFill, styles.glow, { borderRadius: radius, borderColor: c.edge, backgroundColor: c.lime }];
  return over
    ? <Animated.View key="over" entering={FadeIn.duration(90)} pointerEvents="none" aria-hidden style={[look, { opacity: 0.75 }]} />
    : <Animated.View key="landed" entering={pop.duration(800)} pointerEvents="none" aria-hidden style={[look, { opacity: 0 }]} />;
}

/** The task under the pointer. Rendered once at the app root. */
export function DayDragGhost() {
  const c = useTheme();
  const task = useDayDrag((s) => s.task);
  const color = useDayDrag((s) => s.color);
  const at = useAnimatedStyle(() => ({ transform: [{ translateX: px.value + 10 }, { translateY: py.value - 18 }, { rotate: '-3deg' }] }));
  const on = !!task;
  useEffect(() => {
    if (!on || Platform.OS !== 'web') return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') useDayDrag.setState({ task: null, over: null }); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [on]);
  if (!task) return null;
  const sw = listSwatch(color, c.mode);
  return (
    <Animated.View pointerEvents="none" aria-hidden style={[styles.ghost, { backgroundColor: sw.fill, borderColor: c.edge, boxShadow: hardShadow(4, c.edge) }, at]}>
      <Text numberOfLines={1} style={[styles.ghostText, { color: sw.ink }]}>{task.title}</Text>
    </Animated.View>
  );
}

const styles = themed({
  fill: { flex: 1, minWidth: 0 },
  gripRow: { flexDirection: 'row', alignItems: 'center' },
  grip: { width: 34, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  glow: { borderWidth: stroke },
  ghost: { position: 'absolute', left: 0, top: 0, maxWidth: 220, borderWidth: stroke, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  ghostText: { fontFamily: font.bold, fontSize: 14 },
});
