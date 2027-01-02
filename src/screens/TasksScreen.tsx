import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePersistentState } from '../store/drafts';
import { KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type HostInstance, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useShallow } from 'zustand/react/shallow';
import { AccountButton, AppTools, Header, IconButton, MoreButton, ToolTray, TrayAction, HomeKey } from '../components/Header';
import { MicButton } from '../components/MicButton';
import { useDictation } from '../lib/useDictation';
import { ExportButton, SaveButton } from '../components/ExportSheet';
import { openPlan, undated } from '../components/PlanSheet';
import { openExport } from '../store/exporting';
import { AddToGoogle } from '../components/AddToGoogle';
import { EmailMe } from '../components/EmailMe';
import { Bouncy } from '../components/Bouncy';
import { TaskItem } from '../components/TaskItem';
import { LinkedWords } from '../components/Links';
import { ListDot, ShelfBody, TextLink, useListSheets } from '../components/Shelf';
import { CalendarView, MiniCalendar, WeekAgenda, WeekStrip, type OpenTask } from '../components/Calendar';
import { CalendarIcon, Chevron, Collapse, Expand, Grip, Plus } from '../components/Icons';
import { Grain } from '../components/Grain';
import { LIFT, Ribbon, SheetsUnder, ShelfPanel } from '../components/Paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEscape } from '../lib/useEscape';
import { useVisibleArea } from '../lib/useVisibleArea';
import { useKeyboardLift } from '../lib/useKeyboardLift';
import { listAt, measureTargets, useDrag } from '../components/drag';
import { DueEditor } from '../components/DueEditor';
import { RowPress } from '../components/RowPress';
import { moveTo as orderMove, seed, topPosition, unordered } from '../lib/order';
import { useLists, selectCurrent } from '../store/lists';
import { useFooterScroll } from '../components/Footer';
import { useTourTarget } from '../components/tour';
import { Charcoal, useTheme } from '../theme/useTheme';
import { isLedger, useLook } from '../theme/look';
import { font, listSwatch, motion, palette, radius, stroke, type } from '../theme/tokens';
import { liftRoom, brandKey, hardShadow, restShadow, themed } from '../theme/styles';
import { useTasks, visibleTasks, isToday, type Task, type TaskFilter } from '../store/tasks';
import { useUI } from '../store/ui';
import { play } from '../lib/sounds';
import { commaPieces, formatDue, isItemList, parseTask, splitTasks } from '../lib/parseTask';
import { finishTime } from '../lib/times';
import { useNow } from "../lib/useNow";

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? 'Up late.' : h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.';
}

function Progress({ value, slim = false }: { value: number; slim?: boolean }) {
  const c = useTheme();
  const heroFill = useUI((s) => s.heroFill); // in light mode the bar takes the colors picked in the color panel
  const ledger = useLook((s) => s.look === 'ledger');
  const barColors = c.mode === 'dark' || ledger ? c.gradient : (heroFill as unknown as readonly [string, string, ...string[]]);
  const v = useSharedValue(0);
  const [w, setW] = useState(0);
  useEffect(() => { v.value = withSpring(value, motion.spring); }, [value, v]);
  const fill = useAnimatedStyle(() => ({ width: Math.max(0, v.value * (w - 4)) }));
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={[styles.track, slim && styles.trackSlim, { borderColor: c.edge, backgroundColor: c.card }]}
    >
      <Animated.View style={[styles.fill, fill]}>
        <LinearGradient colors={barColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

/** The ⋮⋮ handle: drag to reorder, or onto a list on the shelf to move there. Screen readers get Move up / Move down. */
function DragHandle({ task, onStart, onMove, onEnd, onStep, ty }: {
  task: Task; onStart: (id: string) => void; onMove: (dy: number, x: number, y: number) => void; onEnd: () => void;
  onStep: (id: string, by: number) => void; ty: SharedValue<number>;
}) {
  const c = useTheme();
  // PanResponder rather than a gesture-handler Pan: it works the same with a mouse on the web and with touch on phones
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => onStart(task.id),
    onPanResponderMove: (_e, g) => { ty.set(g.dy); onMove(g.dy, g.moveX, g.moveY); },
    onPanResponderRelease: () => onEnd(),
    onPanResponderTerminate: () => onEnd(),
  }), [task.id, onStart, onMove, onEnd, ty]);
  return (
      <View
        {...responder.panHandlers}
        accessible
        role="button"
        accessibilityLabel={`Reorder ${task.title}. Drag, or use the up and down arrow keys`}
        accessibilityHint="Drag to move it, or drop it on a list"
        accessibilityActions={[{ name: 'decrement', label: 'Move up' }, { name: 'increment', label: 'Move down' }]}
        onAccessibilityAction={(e) => onStep(task.id, e.nativeEvent.actionName === 'decrement' ? -1 : 1)}
        // keyboard: accessibilityActions don't exist on the web, so the arrow keys move the task instead
        {...(Platform.OS === 'web' ? ({ tabIndex: 0, onKeyDown: (e: { key: string; preventDefault: () => void }) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onStep(task.id, e.key === 'ArrowUp' ? -1 : 1); }
        } } as object) : {})}
        style={[styles.grip, isLedger() && styles.gripPlain, Platform.OS === 'web' && ({ cursor: 'grab', touchAction: 'none' } as object)]}
      >
        <Grip size={16} color={c.muted} />
      </View>
  );
}

function DragRow({ dragging, ty, children }: { dragging: boolean; ty: SharedValue<number>; children: ReactNode }) {
  const c = useTheme();
  const moved = useAnimatedStyle(() => (dragging ? { transform: [{ translateY: ty.value }, { rotate: '-1deg' }] } : { transform: [] }));
  return (
    <Animated.View style={[styles.dragRow, dragging && { zIndex: 20, opacity: 0.95, boxShadow: hardShadow(4, c.lime), borderRadius: radius.md + 2 }, moved]}>
      {children}
    </Animated.View>
  );
}

/** A new task being written on the pad itself. Enter saves it and starts the next; leaving saves what's there. */
function NewLine({ onAdd, onClose }: { onAdd: (typed: string) => void; onClose: () => void }) {
  const c = useTheme();
  const [text, setText] = useState('');
  const field = useRef<TextInputInstance>(null);
  const skip = useRef(false); // Escape throws the words away, though it blurs the field too
  const wrap = useRef<HostInstance>(null);
  const add = (typed = text) => { talk.drop(); if (typed.trim()) { onAdd(typed); setText(''); } };
  /** the microphone is part of the line: only going somewhere else counts as leaving */
  const inside = () => !!field.current?.isFocused() || (Platform.OS === 'web' && !!(wrap.current as unknown as HTMLElement | null)?.contains(document.activeElement));
  // spoken words become a task when the talking stops, and the next line is ready
  const talk = useDictation(text, setText, (said) => {
    if (said.trim()) { onAdd(said); setText(''); }
    if (inside() || Platform.OS !== 'web' || document.activeElement === document.body) field.current?.focus(); else onClose();
  });
  return (
    <View ref={wrap} style={[styles.newLine, { borderColor: c.violet, backgroundColor: c.card }]}>
      <View style={[styles.newBox, { borderColor: c.muted }]} aria-hidden />
      <TextInput
        ref={field}
        value={text}
        onChangeText={(v) => { talk.drop(); setText(v); }}
        autoFocus
        placeholder="New task"
        placeholderTextColor={c.muted}
        accessibilityLabel="New task"
        returnKeyType="done"
        submitBehavior="submit"
        blurOnSubmit={false}
        onSubmitEditing={() => { if (!text.trim()) { onClose(); return; } add(); requestAnimationFrame(() => field.current?.focus()); }}
        onKeyPress={(e) => { if (e.nativeEvent.key === 'Escape') { skip.current = true; talk.drop(); onClose(); } }}
        // the web blurs a field just after Enter, and it's back a moment later: only close if it stays away
        onBlur={() => setTimeout(() => {
          if (skip.current || talk.listening() || inside()) return;
          add();
          onClose();
        }, 80)}
        style={[type.entry, { flex: 1, minWidth: 0, color: c.ink, paddingVertical: 8 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
      />
      {/* pressing it must not take the focus, or the empty line would close first */}
      <View {...(Platform.OS === 'web' ? ({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object) : {})}>
        <MicButton label="Speak a new task" size={40} {...talk.mic} />
      </View>
    </View>
  );
}

type PaneProps = { wide: boolean; detailId: string | null; onOpen?: (id: string) => void; /** the pad fills the window, and tasks are written straight onto its lines */ full?: boolean };

function ListPane({ wide, detailId, onOpen, full = false }: PaneProps) {
  const c = useTheme();
  const { tasks, filter, addMany, toggle, remove, rename, cyclePriority, setFilter, undoRemove, clearDone, removeMany, undoBatch } = useTasks(
    useShallow((s) => ({ tasks: s.tasks, filter: s.filter, addMany: s.addMany, toggle: s.toggle, remove: s.remove, rename: s.rename, cyclePriority: s.cyclePriority, setFilter: s.setFilter, undoRemove: s.undoRemove, clearDone: s.clearDone, removeMany: s.removeMany, undoBatch: s.undoBatch })),
  );
  const current = useLists(selectCurrent);
  const listId = current?.id ?? '';
  const showToast = useUI((s) => s.showToast);
  const openShelf = useUI((s) => s.setShelfOpen);
  const [text, setText] = usePersistentState('tasks.composer', '');
  const firstRef = useTourTarget("tasks.first");
  const composerRef = useTourTarget('tasks.composer');
  const filtersRef = useTourTarget('tasks.filters');
  const calendarRef = useTourTarget('tasks.calendar');
  const now = useNow();
  const onScroll = useFooterScroll();
  const [lines, setLines] = useState(20);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  // phones: the one task whose options are showing
  const [expanded, setExpanded] = useState<string | null>(null);
  const onMoveTask = useCallback((id: string) => useListSheets.getState().openMove([id]), []);
  const win = useWindowDimensions();
  const tiny = !wide && win.width < 350;
  // leaving a list ends select mode (derived during render, so there's no extra pass)
  const [selFor, setSelFor] = useState(listId);
  if (selFor !== listId) { setSelFor(listId); setSelecting(false); setPicked([]); setExpanded(null); }

  const mode = current?.sortMode ?? 'smart';
  const mine = useMemo(() => tasks.filter((t) => t.listId === listId), [tasks, listId]);
  // full screen: what's written now stays at the end, line after line, instead of jumping to its place in the order
  const [written, setWritten] = useState<string[]>([]);
  const list = useMemo(() => {
    const sorted = visibleTasks(mine, filter, now, mode);
    if (!written.length) return sorted;
    const last = written.map((id) => sorted.find((t) => t.id === id)).filter((t): t is Task => !!t);
    return [...sorted.filter((t) => !written.includes(t.id)), ...last];
  }, [mine, filter, now, mode, written]);
  const done = mine.filter((t) => t.done).length;
  const total = mine.length;
  const dateless = mine.filter(undated).length;
  const todayCount = mine.filter((t) => !t.done && (isToday(t.due) || (t.due !== null && t.due < now))).length;
  const itemList = isItemList(current?.name ?? '');
  const split = useMemo(() => splitTasks(text), [text]);
  // commas stay in one task unless asked: these are what "Break into" would make
  const bits = useMemo(() => commaPieces(text), [text]);
  // "Keep as one": add the text as a single task instead of splitting it (resets once the field is empty)
  const [whole, setWhole] = useState(false);
  if (whole && !text.trim()) setWhole(false);
  const pieces = whole ? [text.trim()] : split;
  const [focused, setFocused] = useState(false);
  const composer = useRef<TextInputInstance>(null);
  const preview = pieces.length === 1 ? parseTask(pieces[0]) : null;
  // "Keep as typed": save the words as written, without the date read from them (resets once the field is empty)
  const [asTyped, setAsTyped] = useState(false);
  if (asTyped && !text.trim()) setAsTyped(false);
  const guessed = !!preview?.due && preview.title !== pieces[0];
  const keepTyped = asTyped && guessed;
  // "Dinner at 7": offer the times it could be
  const times = useMemo(() => (whole || asTyped || split.length > 1 || bits.length ? [] : finishTime(text)), [text, whole, asTyped, split, bits]);
  const hasExtras = !keepTyped && (pieces.length > 1 || bits.length > 0 || (preview && (preview.due || preview.tag || preview.priority === 'high')));
  // the add field stands out: a light fill in both themes, with a lime ring while typing
  const field = isLedger() ? { bg: c.card, ink: c.ink, hint: c.muted } : { bg: c.mode === 'dark' ? '#F4F1EA' : '#FFFFFF', ink: '#111111', hint: '#6E6B78' };

  // new tasks light up briefly and scroll into view, since the smart order can place them further down
  const scroller = useRef<ScrollViewInstance>(null);
  const rowY = useRef(new Map<string, number>());
  // a task picked in the calendar or the week panel lights up here (it may be picked before this pane opens)
  const [fresh, setFresh] = useState<string[]>(() => { const f = useUI.getState().focusTask; return f ? [f] : []; });
  useEffect(() => {
    if (useUI.getState().focusTask) useUI.setState({ focusTask: null });
    return useUI.subscribe((st) => {
      if (!st.focusTask) return;
      setFresh([st.focusTask]);
      useUI.setState({ focusTask: null });
    });
  }, []);
  useEffect(() => {
    if (!fresh.length) return;
    if (full) { const clear = setTimeout(() => setFresh([]), 1800); return () => clearTimeout(clear); }
    const scroll = setTimeout(() => {
      const ys = fresh.map((id) => rowY.current.get(id)).filter((y): y is number => y != null);
      if (ys.length) scroller.current?.scrollTo({ y: Math.max(0, Math.min(...ys) - 12), animated: true });
    }, 80);
    const clear = setTimeout(() => setFresh([]), 1800);
    return () => { clearTimeout(scroll); clearTimeout(clear); };
  }, [fresh, full]);

  /** Adds tasks to the open list and lights them up. In full screen, and on a line in the pad, they stay where they were written. */
  const place = (parts: string[], o: { asTyped?: boolean; stay?: boolean } = {}) => {
    const stay = full || !!o.stay;
    const made = addMany(parts, listId, { ...(mode === 'manual' ? { position: stay ? Math.max(0, ...mine.map((t) => t.position)) + 1 : topPosition(mine) - parts.length } : {}), asTyped: o.asTyped });
    if (!made.length) return made;
    play('add');
    if (stay) setWritten((w) => [...w, ...made.map((t) => t.id)]);
    if (filter !== 'all') setFilter('all');
    setFresh(made.map((t) => t.id));
    return made;
  };
  const noun = itemList ? 'items' : 'tasks';
  /** What happened, with a way back: several tasks can be undone, and one task with commas in it can still be broken up. */
  const tell = (made: Task[], typed: string, o: { stay?: boolean; undo?: () => void } = {}) => {
    const bits = commaPieces(typed);
    if (made.length > 1) {
      showToast({
        message: `Added ${made.length} ${noun} to ${current?.name ?? 'this list'}`,
        action: { label: 'Undo', run: () => { useTasks.getState().removeMany(made.map((t) => t.id)); o.undo?.(); } },
      });
    } else if (made.length && bits.length) {
      showToast({
        message: 'Added as one',
        action: { label: `Break into ${bits.length} ${noun}`, run: () => { useTasks.getState().removeMany([made[0].id]); tell(place(bits, o), '', o); } },
      });
    }
  };

  // On the full page, spoken words become a task when the talking stops, ready for the next one. In the add box they wait,
  // so they can be fixed first.
  const talk = useDictation(text, setText, (said) => {
    if (!full || !said.trim()) return;
    tell(place(splitTasks(said)), said, { undo: () => setText(said) });
    setText('');
  });
  // full screen: keeps the line being written in view, above a phone's keyboard
  const writeY = useRef(0);
  const padH = useRef(0);
  const showLine = () => scroller.current?.scrollTo({ y: Math.max(0, writeY.current + RULE * 3 - padH.current), animated: true });
  const mic = { ...talk.mic, onStart: () => {
    if (!wide) composer.current?.blur(); // the keyboard would cover the words as they arrive
    talk.mic.onStart();
    if (full) showLine();
  } };
  // the field isn't focused while it listens, so it wouldn't follow the newest words by itself
  useEffect(() => {
    const el = composer.current as unknown as HTMLElement | null;
    if (talk.active && Platform.OS === 'web' && el) el.scrollLeft = el.scrollWidth;
  }, [talk.active, text]);
  const bar = useRef<HostInstance>(null);
  // pressing a button beside the field must not take the focus first: the keyboard would close, the row would move, and the tap would miss
  const holdFocus = Platform.OS === 'web' ? ({ onMouseDown: (e: { target: unknown; preventDefault: () => void }) => { if (e.target !== composer.current) e.preventDefault(); } } as object) : {};
  const lift = useKeyboardLift(bar, !full && !wide && focused);
  const submit = (parts = pieces) => {
    talk.drop(); // or the words just saved would come back
    const made = place(parts, { asTyped: keepTyped && parts === pieces });
    // stay in the field, so items can go in one after another (the + button would otherwise take the focus, and
    // the web blurs a field just after Enter)
    composer.current?.focus();
    requestAnimationFrame(() => composer.current?.focus());
    if (!made.length) return;
    const typed = text;
    setText('');
    // a split that came out wrong can be undone in one go: the tasks go, and the text comes back to fix or keep as one
    tell(made, typed, { undo: () => { setText(typed); composer.current?.focus(); } });
  };

  // wide screens: clicking the empty part of the pad starts a task right there
  const [lineFor, setLineFor] = useState<string | null>(null);
  const writing = lineFor === listId && !selecting && !full;
  const startLine = () => { if (filter !== 'all') setFilter('all'); setLineFor(listId); };
  const endLine = () => { setLineFor(null); setWritten([]); };

  // ---- drag to reorder, or onto a list on the shelf ----
  const ty = useSharedValue(0);
  const rowH = useRef(new Map<string, number>());
  const listRef = useRef(list);
  useLayoutEffect(() => { listRef.current = list; });
  type Drag = { id: string; to: number; lineY: number | null };
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState<Drag | null>(null);
  const over = useDrag((s) => s.overList);

  const reorder = useCallback((id: string, to: number) => {
    const shown = listRef.current;
    const positions = orderMove(shown, id, to);
    if (!positions.size) return;
    if (useLists.getState().lists.find((l) => l.id === listId)?.sortMode !== 'manual') useLists.getState().setSortMode(listId, 'manual');
    useTasks.getState().setPositions(positions);
  }, [listId]);

  const onDragStart = useCallback((id: string) => {
    const from = listRef.current.findIndex((t) => t.id === id);
    drag.current = { id, to: from, lineY: null };
    setDragging(drag.current);
    useDrag.setState({ taskId: id, overList: null });
    if (wide) measureTargets();
  }, [wide]);

  const onDragMove = useCallback((dy: number, x: number, y: number) => {
    const d = drag.current;
    if (!d) return;
    const hit = wide ? listAt(x, y) : null;
    const overList = hit && hit !== listId ? hit : null;
    if (useDrag.getState().overList !== overList) useDrag.setState({ overList });
    // where it would land: how many other rows sit above the dragged row's middle
    const mid = (rowY.current.get(d.id) ?? 0) + dy + (rowH.current.get(d.id) ?? 0) / 2;
    const rest = listRef.current.filter((t) => t.id !== d.id);
    const to = rest.filter((t) => (rowY.current.get(t.id) ?? 0) + (rowH.current.get(t.id) ?? 0) / 2 < mid).length;
    if (to === d.to) return;
    // the lime line shows where it will land (none when it would land where it started)
    const from = listRef.current.findIndex((t) => t.id === d.id);
    const at = rest[to];
    const last = rest[rest.length - 1];
    d.to = to;
    d.lineY = to === from ? null : at ? (rowY.current.get(at.id) ?? 0) - 6 : last ? (rowY.current.get(last.id) ?? 0) + (rowH.current.get(last.id) ?? 0) - 6 : null;
    setDragging({ ...d });
  }, [wide, listId]);

  const onDragEnd = useCallback(() => {
    const d = drag.current;
    const target = useDrag.getState().overList;
    drag.current = null;
    setDragging(null);
    useDrag.setState({ taskId: null, overList: null });
    ty.set(0);
    if (!d) return;
    if (target) {
      const name = useLists.getState().lists.find((l) => l.id === target)?.name ?? 'that list';
      useTasks.getState().moveTo([d.id], target);
      play('drop');
      showToast({ message: `Moved to ${name}`, action: { label: 'Undo', run: () => useTasks.getState().moveTo([d.id], listId) } });
      return;
    }
    play('drop');
    reorder(d.id, d.to);
  }, [listId, reorder, showToast, ty]);

  const onStep = useCallback((id: string, by: number) => {
    const from = listRef.current.findIndex((t) => t.id === id);
    if (from >= 0) reorder(id, from + by);
  }, [reorder]);

  const setOrder = (next: 'smart' | 'manual') => {
    if (next === mode) return;
    // the first switch to "Mine" starts from the order on screen
    if (next === 'manual' && unordered(mine)) useTasks.getState().setPositions(seed(list));
    useLists.getState().setSortMode(listId, next);
  };

  const onToggle = useCallback((id: string) => {
    const { tasks: all } = useTasks.getState();
    const t = all.find((x) => x.id === id);
    toggle(id);
    if (!t) return;
    const left = all.some((x) => x.listId === t.listId && x.id !== id && !x.done);
    play(t.done ? 'undo' : left ? 'done' : 'allDone');
  }, [toggle]);

  const onDelete = useCallback((id: string) => {
    remove(id);
    play('remove');
    showToast({ message: 'Task deleted', action: { label: 'Undo', run: undoRemove } });
  }, [remove, showToast, undoRemove]);

  const onSelect = useCallback((id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])), []);
  const endSelect = () => { setSelecting(false); setPicked([]); };
  const allPicked = list.length > 0 && list.every((t) => picked.includes(t.id));

  const tool = (run: () => void) => () => { useUI.getState().setTools(false); run(); };
  const menu = (run: () => void) => () => { setMenuOpen(false); run(); };
  const lists = useLists.getState();
  const menuItems: { label: string; danger?: boolean; run: () => void }[] = current ? [
    { label: 'Edit list', run: () => useListSheets.getState().openEditor(current.id) },
    { label: 'Duplicate', run: () => { const r = lists.duplicate(current.id); showToast({ message: r.ok ? `Copied "${current.name}"` : r.reason }); } },
    ...(dateless ? [{ label: 'Plan for me', run: () => openPlan(current.id) }] : []),
    { label: 'Export', run: () => openExport('list', current.id) },
    { label: wide ? 'Save to shelf' : 'To shelf', run: () => {
      const r = useLists.getState().archive(current.id);
      if (r.ok) useUI.getState().flashShelf(current.id);
      showToast(r.ok ? { message: `"${current.name}" is on the shelf`, action: { label: 'Undo', run: () => useLists.getState().restore(current.id) } } : { message: r.reason });
    } },
    { label: wide ? 'Delete list' : 'Delete', danger: true, run: () => {
      const r = useLists.getState().remove(current.id);
      if (r.ok) play('remove');
      showToast(r.ok ? { message: `Deleted "${current.name}" and its ${total === 1 ? 'task' : 'tasks'}`, action: { label: 'Undo', run: useLists.getState().undoRemove } } : { message: r.reason });
    } },
  ] : [];

  const filters: { key: TaskFilter; label: string }[] = [
    { key: 'all', label: `All ${total}` },
    { key: 'today', label: `Today ${todayCount}` },
    { key: 'done', label: `Done ${done}` },
  ];

  const breakUp = (
    <Bouncy accessibilityRole="button" onPress={() => submit(bits)} hitSlop={10} style={[styles.keepBtn, styles.breakBtn, { backgroundColor: c.onLime }]}>
      <Text style={[styles.previewText, { color: c.lime }]}>Break into {bits.length} {noun}</Text>
    </Bouncy>
  );
  // what the typed text will turn into
  const typedAs = times.length ? (
          <View accessibilityRole="menu" accessibilityLabel="Suggested times" style={[styles.preview, wide ? styles.previewWide : styles.previewNarrow, full && styles.previewInline, { backgroundColor: c.lime, borderColor: c.edge, columnGap: 6 }]}>
            {times.map((t) => (
              <Bouncy key={t.label} accessibilityRole="menuitem" accessibilityLabel={`Set the time to ${t.label}`} onPress={() => { setText(t.text); composer.current?.focus(); }} hitSlop={4} style={[styles.keepBtn, styles.timeBtn, { backgroundColor: c.onLime }]}>
                <Text style={[styles.previewText, { color: c.lime }]}>{t.label}</Text>
              </Bouncy>
            ))}
          </View>
        ) : hasExtras ? (
          <Animated.View entering={FadeIn.duration(motion.fast)} exiting={FadeOut.duration(motion.fast)} style={[styles.preview, wide ? styles.previewWide : styles.previewNarrow, full && styles.previewInline, { backgroundColor: c.lime, borderColor: c.edge }]}>
            <Text style={[styles.previewText, styles.previewGrow, { color: c.onLime }]} numberOfLines={1} accessibilityLiveRegion="polite">
              {pieces.length > 1
                ? `Adds ${pieces.length} ${noun}`
                : [bits.length ? 'Adds one' : null, preview!.due ? `${isLedger() ? '' : '⏰ '}${formatDue(preview!.due)}` : null, preview!.tag ? (isLedger() ? preview!.tag[0].toUpperCase() + preview!.tag.slice(1) : `#${preview!.tag}`) : null, preview!.priority === 'high' ? 'High priority' : null, guessed ? `saves as "${preview!.title}"` : null].filter(Boolean).join('  ·  ')}
            </Text>
            {guessed && pieces.length === 1 ? (
              <Bouncy accessibilityRole="button" accessibilityLabel="Keep as typed, with no due date" onPress={() => { setAsTyped(true); composer.current?.focus(); }} style={[styles.keepBtn, { backgroundColor: c.onLime }]}>
                <Text style={[styles.previewText, { color: c.lime }]}>Keep as typed ✕</Text>
              </Bouncy>
            ) : null}
            {bits.length && pieces.length === 1 ? breakUp : null}
            {pieces.length > 1 ? (
              <Bouncy accessibilityRole="button" accessibilityLabel="Keep as one task" onPress={() => { setWhole(true); composer.current?.focus(); }} style={[styles.keepBtn, { backgroundColor: c.onLime }]}>
                <Text style={[styles.previewText, { color: c.lime }]}>Keep as one ✕</Text>
              </Bouncy>
            ) : null}
          </Animated.View>
        ) : keepTyped ? (
          <Animated.View entering={FadeIn.duration(motion.fast)} style={[styles.preview, wide ? styles.previewWide : styles.previewNarrow, full && styles.previewInline, { backgroundColor: c.card, borderColor: c.edge }]}>
            <Text style={[styles.previewText, styles.previewGrow, { color: c.ink }]} numberOfLines={1} accessibilityLiveRegion="polite">Saves as typed, no date</Text>
            <Bouncy accessibilityRole="button" accessibilityLabel={`Use the due date ${formatDue(preview!.due!)}`} onPress={() => { setAsTyped(false); composer.current?.focus(); }} style={[styles.keepBtn, { backgroundColor: c.ink }]}>
              <Text style={[styles.previewText, { color: c.inverseInk }]}>Use {formatDue(preview!.due!)}</Text>
            </Bouncy>
          </Animated.View>
        ) : whole && split.length > 1 ? (
          <Animated.View entering={FadeIn.duration(motion.fast)} style={[styles.preview, wide ? styles.previewWide : styles.previewNarrow, full && styles.previewInline, { backgroundColor: c.card, borderColor: c.edge }]}>
            <Text style={[styles.previewText, { color: c.ink }]}>As one task</Text>
            <Bouncy accessibilityRole="button" accessibilityLabel={`Split into ${split.length}`} onPress={() => { setWhole(false); composer.current?.focus(); }} style={[styles.keepBtn, { backgroundColor: c.ink }]}>
              <Text style={[styles.previewText, { color: c.inverseInk }]}>Split into {split.length}</Text>
            </Bouncy>
          </Animated.View>
        ) : null;

  const input = (
          <TextInput
            ref={composer}
            value={text}
            onChangeText={(v) => {
              // typing the next item closes the last message, which sits where the split preview appears
              if (!text && v && useUI.getState().toast) useUI.getState().hideToast();
              talk.drop();
              setText(v);
            }}
            onSubmitEditing={() => submit()}
            placeholder={talk.active ? 'Listening…' : full ? (list.length ? 'Next line…' : 'Write a task, then press Enter') : !wide ? (itemList ? 'Add an item…' : 'Add a task…') : `Add to ${current?.name ?? 'this list'}… ${itemList ? '"oat milk"' : '"call mom 5pm"'}`}
            placeholderTextColor={full ? c.muted : field.hint}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            returnKeyType="done"
            submitBehavior="submit"
            blurOnSubmit={false}
            accessibilityLabel={`New task in ${current?.name ?? 'this list'}`}
            style={[full ? [styles.lineInput, { color: c.ink }] : [styles.input, { color: field.ink, borderColor: c.edge, backgroundColor: field.bg }, (focused || talk.active) && { boxShadow: `0px 0px 0px 3px ${c.lime}` }], Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          />
  );

  // full screen: the few things worth having at hand. Nothing opens the keyboard until a line (or New line) is tapped.
  const fullTools = (
    <View style={styles.fullTools} accessibilityRole="toolbar">
      <Bouncy accessibilityRole="button" accessibilityLabel="New line" onPress={() => { composer.current?.focus(); scroller.current?.scrollToEnd({ animated: true }); }}
        style={[styles.pill, styles.fullTool, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Text style={[styles.chipText, { color: c.ink }]}>+ Line</Text>
      </Bouncy>
      <Bouncy accessibilityRole="button" accessibilityLabel={mode === 'smart' ? 'Order: smart. Switch to my order' : 'Order: mine. Switch to smart order'} onPress={() => setOrder(mode === 'smart' ? 'manual' : 'smart')}
        style={[styles.pill, styles.fullTool, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Text style={[styles.chipText, { color: c.ink }]}>⇅ {mode === 'smart' ? 'Smart' : 'Mine'}</Text>
      </Bouncy>
      {wide ? null : <View style={{ flex: 1 }} />}
      {current ? (<>
        <SaveButton what="list" id={current.id} size={38} named={wide} />
        <ExportButton what="list" id={current.id} label="Export this list" size={38} named={!tiny} />
      </>) : null}
    </View>
  );

  // shopping and packing lists have it in the menu only: their items don't need a day each
  const canPlan = !!current && dateless > 1 && filter === 'all' && !itemList && !full && !selecting;
  const planButton = (
    <Bouncy accessibilityRole="button" accessibilityLabel={`Plan for me: suggest a day for ${dateless} tasks with no date`} onPress={() => { setMenuOpen(false); if (current) openPlan(current.id); }}
      style={[styles.pill, !wide && styles.planBtn, { borderColor: c.edge, backgroundColor: c.violet }]}>
      <Text style={[styles.chipText, { color: c.onViolet }]}>Plan for me</Text>
    </Bouncy>
  );

  // phones: beside the title, or with the other tools where that leaves the list's name no room
  const calendarButton = <IconButton label="Calendar" refCb={calendarRef} onPress={tool(() => useUI.getState().openCalendar('month', now, null))}><CalendarIcon size={21} color={c.ink} /></IconButton>;
  const clearDoneTasks = () => { const n = clearDone(listId); play('remove'); showToast({ message: `Cleared ${n} finished ${n === 1 ? 'task' : 'tasks'}` }); };
  const headline = total === 0 ? 'A clean slate.' : done === total ? 'All done.' : `${done} of ${total} done.`;
  const pad = wide ? styles.padWide : styles.pad;

  const tight = useWindowDimensions().width < 360;
  const plain = isLedger(); // the filters are tabs on the planner page itself
  const orderName = mode === 'smart' ? 'Smart order' : 'My order';
  const tabsRow = (
    <View ref={filtersRef} style={[styles.tabsRow, tight && styles.tabsTight, wide && styles.tabsWide, { borderColor: c.ink }]} accessibilityRole="radiogroup">
      {filters.map((f) => {
        const on = f.key === filter;
        return (
          <Bouncy key={f.key} accessibilityRole="radio" accessibilityLabel={f.label} aria-checked={on} onPress={() => setFilter(f.key)} style={[styles.pageTab, { borderColor: on ? c.violet : 'transparent' }]} still>
            <Text style={[styles.chipText, styles.pageTabText, { color: on ? c.ink : c.muted }]}>{f.label}</Text>
          </Bouncy>
        );
      })}
      <View style={{ flex: 1 }} />
      {filter === 'done' && done > 0 ? (
        <Bouncy onPress={clearDoneTasks} accessibilityRole="button" style={styles.pageTab} still><Text style={[styles.chipText, styles.pageTabText, { color: c.danger }]}>Clear</Text></Bouncy>
      ) : (
        <Bouncy accessibilityRole="button" accessibilityLabel={mode === 'smart' ? 'Order: smart. Switch to my order' : 'Order: mine. Switch to smart order'} onPress={() => setOrder(mode === 'smart' ? 'manual' : 'smart')} style={styles.pageTab} still>
          <Text style={[styles.chipText, styles.pageTabText, { color: c.violet }]}>{wide ? orderName : orderName.replace(' order', '')}</Text>
        </Bouncy>
      )}
      <View style={[styles.second, { backgroundColor: c.ink }]} aria-hidden />
    </View>
  );
  // empty ruled lines under the tasks, down to the bottom of the page
  const minimal = useUI((s) => s.minimal);
  const emptyLines = plain && !minimal ? <View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', left: 34 }]}>{Array.from({ length: 24 }, (_, i) => <View key={i} style={{ height: 56, flexShrink: 0, borderBottomWidth: 1, borderColor: c.rule }} />)}</View> : null;
  const compose = useUI((s) => s.compose);
  useEffect(() => {
    if (!compose) return;
    const t = setTimeout(() => { useUI.setState({ compose: false }); composer.current?.focus(); }, 300); // once the page has slid in
    return () => clearTimeout(t);
  }, [compose]);

  return (
    <View style={{ flex: 1 }}>
      {menuOpen ? <Pressable style={[StyleSheet.absoluteFill, { zIndex: 9 }]} onPress={() => setMenuOpen(false)} accessibilityLabel="Close menu" /> : null}
      {full ? (<>
        <View style={[styles.fullTop, { borderColor: c.edge, backgroundColor: c.paper }]}>
          <ListDot color={current?.color ?? 'violet'} size={14} />
          <Text style={[styles.title, styles.fullTitle, { color: c.ink }]} numberOfLines={1} accessibilityRole="header">{current?.emoji ? `${current.emoji} ` : ''}{current?.name ?? 'Tasks'}</Text>
          <Text style={[type.small, { color: c.muted }]} numberOfLines={1}>{done} of {total}</Text>
          {wide ? fullTools : null}
          <Bouncy accessibilityRole="button" accessibilityLabel="Exit full screen" onPress={() => useUI.getState().setFullPad(false)}
            style={[styles.pill, styles.fullExit, { borderColor: brandKey(c).edge, backgroundColor: brandKey(c).fill }]}>
            <Collapse size={16} color={brandKey(c).ink} />
            {wide ? <Text style={[styles.chipText, { color: brandKey(c).ink }]}>Exit full screen</Text> : null}
          </Bouncy>
        </View>
        {wide ? null : <View style={[styles.fullBar, { borderColor: c.rule, backgroundColor: c.paper }]}>{fullTools}</View>}
      </>) : (<>
      <View style={[pad, styles.titleWrap]}>
        <View style={styles.titleRow}>
          {wide || tiny ? null : <HomeKey />}
          <Pressable
            disabled={wide}
            onPress={() => openShelf(true)}
            accessibilityRole={wide ? 'header' : 'button'}
            accessibilityLabel={wide ? current?.name : `${current?.name ?? 'List'}. Open your shelf of lists`}
            style={styles.titleBtn}
          >
            {plain ? null : <ListDot color={current?.color ?? 'violet'} size={16} />}
            <Text style={[styles.title, plain && styles.titlePlain, !wide && styles.titleNarrow, { color: c.ink }]} numberOfLines={1}>{current?.emoji ? `${current.emoji} ` : ''}{current?.name ?? 'Tasks'}</Text>
            {wide ? null : plain ? <View style={{ transform: [{ rotate: '90deg' }] }}><Chevron size={18} color={c.ink} /></View> : <Text style={[styles.chev, { color: c.ink }]}>▾</Text>}
          </Pressable>
          {wide ? (<>
          <Bouncy ref={calendarRef} accessibilityRole="button" accessibilityLabel="Calendar" onPress={() => { setMenuOpen(false); useUI.getState().openCalendar('month', Date.now(), null); }}
            style={[styles.iconPill, win.width >= ROOMY && styles.iconNamed, { borderColor: c.edge, backgroundColor: c.card }]}>
            <CalendarIcon size={18} color={c.ink} />
            {win.width >= ROOMY ? <Text style={[styles.chipText, { color: c.ink }]}>Calendar</Text> : null}
          </Bouncy>
          {current ? <ExportButton what="list" id={current.id} label="Export this list" size={34} named={win.width >= ROOMY} /> : null}
          <Bouncy accessibilityRole="button" accessibilityLabel="Full screen" onPress={() => { setMenuOpen(false); useUI.getState().setFullPad(true); }}
            style={[styles.iconPill, { borderColor: c.edge, backgroundColor: c.card }]}>
            <Expand size={16} color={c.ink} />
          </Bouncy>
          <Bouncy accessibilityRole="button" accessibilityLabel="New list" onPress={() => { setMenuOpen(false); useListSheets.getState().openEditor(); }}
            style={[styles.pill, styles.newPill, { borderColor: c.edge, backgroundColor: plain ? c.card : c.lime }, plain && [styles.iconNamed, styles.inRow]]}>
            {plain ? <Plus size={16} color={c.ink} /> : null}
            <Text style={[styles.chipText, { color: plain ? c.ink : c.onLime }]}>{plain ? 'List' : '+ List'}</Text>
          </Bouncy>
          <Bouncy accessibilityRole="button" accessibilityLabel={selecting ? 'Done selecting' : 'Select tasks'} onPress={() => (selecting ? endSelect() : (setSelecting(true), setMenuOpen(false)))}
            style={[styles.pill, { borderColor: c.edge, backgroundColor: selecting ? c.ink : c.card }]}>
            <Text style={[styles.chipText, { color: selecting ? c.inverseInk : c.ink }]}>{selecting ? 'Done' : 'Select'}</Text>
          </Bouncy>
          <Bouncy accessibilityRole="button" accessibilityLabel="List actions" aria-expanded={menuOpen} onPress={() => setMenuOpen(!menuOpen)}
            style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}>
            <Text style={[styles.chipText, { color: c.ink }]}>···</Text>
          </Bouncy>
          </>) : (<>{win.width >= 360 ? calendarButton : null}<MoreButton /><AccountButton /></>)}
          {menuOpen ? (
            <Animated.View entering={FadeIn.duration(motion.fast)} style={[styles.menu, { backgroundColor: c.card, borderColor: c.edge, boxShadow: hardShadow(4, c.edge) }]} role="menu">
              {menuItems.map((m) => (
                <RowPress key={m.label} role="menuitem" onPress={menu(m.run)} style={styles.menuItem}>
                  <Text style={[styles.menuText, { color: m.danger ? c.danger : c.ink }]}>{m.label}</Text>
                </RowPress>
              ))}
            </Animated.View>
          ) : null}
        </View>
        {wide ? (
          <View style={styles.headRow}>
            <Text style={[plain ? type.body : type.title, { color: plain ? c.muted : c.violet, marginTop: 2, flexShrink: 1 }]}>{greeting()} {headline}</Text>
            {canPlan ? planButton : null}
          </View>
        ) : (
          <ToolTray more={menuItems.map((m) => <TrayAction key={m.label} label={m.label} danger={m.danger} onPress={tool(m.run)} />)}>
            {win.width >= 360 ? null : calendarButton}
            <IconButton label="Select tasks" onPress={tool(() => setSelecting(true))}><Text style={[styles.toolText, { color: c.ink }]}>✓</Text></IconButton>
            <IconButton label="New list" onPress={tool(() => useListSheets.getState().openEditor())}><Text style={[styles.toolText, { color: c.ink }]}>+</Text></IconButton>
            <AppTools />
          </ToolTray>
        )}
        {plain && !wide ? (
          <View style={[styles.headRow, styles.headPhone]}>
            <Text style={[type.small, { color: c.muted, flex: 1 }]} numberOfLines={1}>{headline}</Text>
            {current ? <ExportButton what="list" id={current.id} label="Export this list" size={38} /> : null}
            <Bouncy accessibilityRole="button" accessibilityLabel="Full screen" hitSlop={4} onPress={() => useUI.getState().setFullPad(true)} style={[styles.expander, { borderColor: c.edge, backgroundColor: c.card }]}>
              <Expand size={18} color={c.ink} />
            </Bouncy>
          </View>
        ) : null}
      </View>
      <View style={pad}>
        {wide && !plain ? <Progress value={total ? done / total : 0} /> : null}
        {selecting ? (
          // always dark, in both themes: lime and coral links are unreadable on the light bar dark mode would give
          <View style={[styles.selectBar, { backgroundColor: plain ? '#242426' : palette.ink }]}>
            <Text style={[styles.chipText, { color: palette.paper, flex: 1 }]}>{picked.length} selected</Text>
            <TextLink color={palette.paper} onPress={() => setPicked(allPicked ? [] : list.map((t) => t.id))}>{allPicked ? 'Select none' : 'Select all'}</TextLink>
            <TextLink color={plain ? '#DCC7A6' : palette.lime} onPress={() => { if (picked.length) useListSheets.getState().openMove(picked, endSelect); }}>Move to…</TextLink>
            <TextLink color={plain ? '#F0A48C' : palette.coral} onPress={() => {
              if (!picked.length) return;
              removeMany(picked);
              play('remove');
              showToast({ message: `Deleted ${picked.length} ${picked.length === 1 ? 'task' : 'tasks'}`, action: { label: 'Undo', run: undoBatch } });
              endSelect();
            }}>Delete</TextLink>
            {wide ? null : <TextLink color={palette.paper} onPress={endSelect}>Done</TextLink>}
          </View>
        ) : plain ? <View style={{ height: wide ? 16 : 8 }} /> : (
        <View ref={filtersRef} style={[styles.chips, !wide && styles.chipsNarrow]} accessibilityRole="radiogroup">
          {filters.map((f) => {
            const on = f.key === filter;
            return (
              <Bouncy key={f.key} accessibilityRole="radio" accessibilityLabel={f.label} aria-checked={on} onPress={() => setFilter(f.key)}
                style={[styles.chip, !wide && styles.chipNarrow, tiny && styles.chipTiny, { borderColor: c.edge, backgroundColor: on ? c.tab : c.card }]}>
                <Text style={[styles.chipText, { color: on ? c.onTab : c.ink }]}>{f.label}</Text>
              </Bouncy>
            );
          })}
          {/* phones: one button that switches the order, so it stays on the filters' row and the pad gets the space */}
          {!wide ? (filter === 'done' && done > 0 ? null : (
            <Bouncy accessibilityRole="button" accessibilityLabel={mode === 'smart' ? 'Order: smart. Switch to my order' : 'Order: mine. Switch to smart order'} onPress={() => setOrder(mode === 'smart' ? 'manual' : 'smart')}
              style={[styles.chip, styles.chipNarrow, tiny && styles.chipTiny, { borderColor: 'transparent', marginLeft: 'auto' }]}>
              <Text style={[styles.chipText, { color: c.ink }]}>⇅ {mode === 'smart' ? 'Smart' : 'Mine'}</Text>
            </Bouncy>
          )) : <View style={styles.orderToggle} accessibilityRole="radiogroup" accessibilityLabel="Order">
            {(['smart', 'manual'] as const).map((m) => (
              <Bouncy key={m} accessibilityRole="radio" aria-checked={mode === m} accessibilityLabel={m === 'smart' ? 'Smart order' : 'My order'} onPress={() => setOrder(m)}
                style={[styles.orderChip, { borderColor: c.edge, backgroundColor: mode === m ? c.tab : c.card }]}>
                <Text style={[styles.orderText, { color: mode === m ? c.onTab : c.ink }]}>{m === 'smart' ? 'Smart' : 'Mine'}</Text>
              </Bouncy>
            ))}
          </View>}
          {filter === 'done' && done > 0 ? (
            <Bouncy onPress={clearDoneTasks}
              accessibilityRole="button" style={[styles.chip, { borderColor: c.edge, marginLeft: 'auto' }]}>
              <Text style={[styles.chipText, { color: c.danger }]}>Clear</Text>
            </Bouncy>
          ) : null}
        </View>
        )}
      </View>

      </>)}

      {/* notepad page: ruled lines scroll with the list; the composer sits below it, pinned above the tab bar */}
      <View style={full ? styles.fullPad : [styles.pad, styles.sheetPad, wide ? styles.sheetPadWide : styles.sheetPadNarrow]}>
        {full ? null : <View style={[StyleSheet.absoluteFill, styles.pages, wide ? styles.sheetPadWide : styles.pagesNarrow]} pointerEvents="none"><View style={{ flex: 1 }}><SheetsUnder /></View></View>}
        <View style={[styles.sheet, { backgroundColor: c.paper, borderColor: c.edge }, full ? styles.sheetFull : plain ? styles.sheetPlain : { boxShadow: hardShadow(5, c.edge) }]}>
          {plain && !minimal ? <LinearGradient colors={[c.mode === 'dark' ? 'rgba(0,0,0,0.3)' : 'rgba(90,65,35,0.11)', 'rgba(90,65,35,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fold} pointerEvents="none" /> : null}
          {minimal ? null : <View style={plain ? [styles.marginPlain, !wide && styles.marginNarrow, { borderColor: c.gradient[0] }] : [styles.margin, !wide && styles.marginNarrow, { backgroundColor: c.soft }]} aria-hidden />}
          {plain && !full ? <>{tabsRow}<Ribbon right={wide ? 30 : 14} tall={wide ? 62 : 50} /></> : null}
          {full || wide || plain ? null : (
            <View style={[styles.strip, { borderColor: c.rule }]}>
              <Text style={[styles.stripText, { color: c.ink }]} numberOfLines={1}>{total === 0 ? 'A clean slate' : done === total ? 'All done' : `${done} of ${total} done`}</Text>
              <Progress value={total ? done / total : 0} slim />
              {current ? <ExportButton what="list" id={current.id} label="Export this list" size={38} /> : null}
              {/* always the logo's green, whatever colors are picked */}
              <Bouncy accessibilityRole="button" accessibilityLabel="Full screen" hitSlop={6} onPress={() => useUI.getState().setFullPad(true)}
                style={[styles.expander, { borderColor: brandKey(c).edge, backgroundColor: brandKey(c).fill }]}>
                <Expand size={18} color={brandKey(c).ink} />
              </Bouncy>
            </View>
          )}
          <ScrollView
            ref={scroller}
            style={{ flex: 1 }}
            contentContainerStyle={[styles.sheetScroll, plain && styles.sheetScrollPlain, !wide && styles.sheetScrollNarrow, plain && !wide && styles.sheetScrollPlainNarrow, full && styles.sheetScrollFull]}
            keyboardShouldPersistTaps="handled"
            onScroll={onScroll}
            // the keyboard opening or closing changes how much of the page shows
            onLayout={(e) => { padH.current = e.nativeEvent.layout.height; if (full && !wide && focused) showLine(); }}
            scrollEventThrottle={32}
            onContentSizeChange={(_, h) => {
              setLines(Math.ceil(h / RULE) + 1);
              if (full && (focused || talk.listening())) scroller.current?.scrollToEnd({ animated: true }); // keep the line being written in view
            }}
          >
            <View style={[styles.lines, { pointerEvents: 'none' }]} aria-hidden>
              {plain || minimal ? null : Array.from({ length: lines }, (_, i) => <View key={i} style={[styles.line, { borderColor: c.rule }]} />)}
            </View>
            <View style={{ minHeight: 60 }}>
              {list.map((t, i) => (
                <View key={t.id} onLayout={(e) => { rowY.current.set(t.id, e.nativeEvent.layout.y); rowH.current.set(t.id, e.nativeEvent.layout.height); }}
                  style={dragging?.id === t.id ? { zIndex: 20 } : null}>
                  <DragRow dragging={dragging?.id === t.id} ty={ty}>
                    {selecting ? null : <DragHandle task={t} onStart={onDragStart} onMove={onDragMove} onEnd={onDragEnd} onStep={onStep} ty={ty} />}
                    <View style={{ flex: 1 }}>
                      <TaskItem now={now} tourRef={i === 0 ? firstRef : undefined} task={t} onToggle={onToggle} onDelete={onDelete} onRename={rename} onPriority={cyclePriority}
                        selecting={selecting} selected={picked.includes(t.id)} onSelect={onSelect} onOpen={onOpen} active={t.id === detailId || fresh.includes(t.id)}
                        tapEdits={full} compact={!wide} expanded={expanded === t.id} onExpand={setExpanded} onMove={onMoveTask} />
                    </View>
                  </DragRow>
                </View>
              ))}
              {dragging && !over && dragging.lineY != null ? (
                <View style={[styles.dropLine, { top: dragging.lineY, backgroundColor: c.lime, borderColor: c.edge, pointerEvents: 'none' }]} aria-hidden />
              ) : null}
              {dragging && over ? (
                <View style={[styles.dropNote, { backgroundColor: c.lime, borderColor: c.edge, pointerEvents: 'none' }]}>
                  <Text style={[styles.previewText, { color: c.onLime }]}>Drop to move to {useLists.getState().lists.find((l) => l.id === over)?.name}</Text>
                </View>
              ) : null}
              {writing ? <NewLine key={listId} onAdd={(typed) => tell(place(splitTasks(typed), { stay: true }), typed, { stay: true })} onClose={endLine} /> : null}
              {canPlan && !wide && !writing ? (
                <View style={[styles.planRow, plain && styles.planRowPlain]}>
                  {planButton}
                  <Text style={[type.small, { color: c.muted, flexShrink: 1 }]}>{dateless} tasks have no date</Text>
                </View>
              ) : null}
              {list.length === 0 && !full && !writing ? (
                <Animated.View entering={FadeIn} style={[styles.empty, { borderColor: c.muted, pointerEvents: 'none' }]}>
                  <Text style={[type.title, { color: c.ink, textAlign: 'center' }]}>
                    {filter === 'done' ? 'Nothing finished yet' : filter === 'today' ? 'Nothing due today' : 'No tasks yet'}
                  </Text>
                  <Text style={[type.small, { color: c.muted, textAlign: 'center', marginTop: 6 }]}>
                    {filter === 'done' ? 'Checked-off tasks will land here.' : wide ? 'Click anywhere here to start one, or add it below.' : 'Add one below. Try "Water plants tonight".'}
                  </Text>
                </Animated.View>
              ) : null}
            </View>
            {full ? (<>
              <View {...holdFocus} onLayout={(e) => { writeY.current = e.nativeEvent.layout.y; }} style={[styles.writeLine, talk.active && { backgroundColor: c.card, borderRadius: radius.md, boxShadow: `0px 0px 0px 2px ${c.violet}` }]}>
                {input}
                <MicButton label="Speak a task" size={38} {...mic} />
                {text.trim() ? (
                  <Bouncy accessibilityRole="button" accessibilityLabel="Add task" onPress={() => submit()} style={[styles.lineAdd, { backgroundColor: c.coral, borderColor: c.edge }]}>
                    <Text style={[styles.chipText, { color: c.onCoral }]}>Enter ↵</Text>
                  </Bouncy>
                ) : null}
              </View>
              {typedAs}
              {/* the rest of the page: tap any line to write */}
              <Pressable onPress={() => composer.current?.focus()} accessible={false} tabIndex={-1} style={[styles.restOfPage, Platform.OS === 'web' && ({ cursor: 'text' } as object)]}>{emptyLines}</Pressable>
            </>) : wide && !selecting ? (
              // the space around and under the tasks: click it to start one. Keyboards and screen readers have the add field
              <Pressable onPress={startLine} accessible={false} aria-hidden tabIndex={-1} style={[list.length || plain ? styles.under : styles.around, Platform.OS === 'web' && ({ cursor: 'text' } as object)]}>{emptyLines}</Pressable>
            ) : plain ? <View style={styles.under}>{emptyLines}</View> : null}
          </ScrollView>
          {plain ? <Grain strength={0.7} /> : null}
          {full || !wide || plain || minimal ? null : <View style={[styles.holes, { pointerEvents: 'none' }]} aria-hidden>
            {[0, 1, 2, 3].map((i) => <View key={i} style={[styles.hole, { backgroundColor: c.bg, borderColor: c.edge }]} />)}
          </View>}
        </View>
      </View>
      {full ? null : <View ref={bar} {...holdFocus} style={[styles.composerWrap, wide ? styles.composerWide : styles.composerNarrow, lift > 0 && { transform: [{ translateY: -lift }] }]}>
        {typedAs}
        <View ref={composerRef} style={[styles.composer, { backgroundColor: c.taupe, borderColor: c.edge, boxShadow: hardShadow(3, c.edge) }, plain && styles.composerPlain]}>
          {input}
          <MicButton label="Speak a task" size={46} {...mic} />
          <Bouncy
            accessibilityRole="button"
            accessibilityLabel="Add task"
            aria-disabled={!text.trim()}
            onPress={() => submit()}
            style={[styles.add, { backgroundColor: text.trim() || plain ? c.coral : c.cardAlt, borderColor: plain ? c.coral : c.edge }]}
          >
            {plain ? <Plus size={22} color={c.onCoral} /> : <Text style={[styles.plus, { color: text.trim() ? c.onCoral : c.ink }]}>+</Text>}
          </Bouncy>
        </View>
      </View>}
    </View>
  );
}

/** Desktop: everything about the selected task. */
function Details({ id, onClose }: { id: string | null; onClose: () => void }) {
  const c = useTheme();
  const currentId = useLists((s) => selectCurrent(s)?.id);
  // only tasks on the open list show here, so switching lists clears the pane
  const task = useTasks((s) => s.tasks.find((t) => t.id === id && t.listId === currentId));
  const list = useLists((s) => s.lists.find((l) => l.id === task?.listId));
  const showToast = useUI((s) => s.showToast);
  if (!task) {
    return (
      <Pressable accessibilityRole="button" onPress={onClose}>
        <Text style={[type.small, { color: c.muted, marginTop: 6 }]}>That task isn{"\u2019"}t on this list. Show your week.</Text>
      </Pressable>
    );
  }
  const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
  const field = (k: string, v: ReactNode) => (
    <View style={{ marginBottom: 12 }}>
      <Text style={[type.label, { color: c.muted }]}>{k}</Text>
      {typeof v === 'string' ? <Text style={[type.body, { color: c.ink, marginTop: 2 }]}>{v}</Text> : v}
    </View>
  );
  return (
    <ScrollView>
      <Text style={[type.title, { color: c.ink, marginBottom: 14 }]}><LinkedWords>{task.title}</LinkedWords></Text>
      {field('List', (
        <View style={[styles.detailList]}>
          <ListDot color={list?.color ?? 'violet'} size={10} />
          <Text style={[type.body, { color: c.ink }]}>{list?.name ?? '—'}</Text>
        </View>
      ))}
      {field('Status', task.done ? `Done ${when(task.completedAt)}` : 'Open')}
      {field('Due', task.done ? (task.due ? formatDue(task.due) : 'No due date') : <View style={{ marginTop: 6 }}><DueEditor key={task.id} task={task} /></View>)}
      {task.due && !task.done ? <View style={{ marginBottom: 14, gap: 8 }}><EmailMe taskId={task.id} /><AddToGoogle id={task.id} title={task.title} due={task.due} /></View> : null}
      {field('Priority', (
        <Bouncy accessibilityRole="button" accessibilityLabel={`Priority ${task.priority}. Change priority`} onPress={() => useTasks.getState().cyclePriority(task.id)}
          style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card, alignSelf: 'flex-start', marginTop: 4 }]}>
          <Text style={[styles.chipText, { color: c.ink }]}>{task.priority[0].toUpperCase() + task.priority.slice(1)}</Text>
        </Bouncy>
      ))}
      {field('Tag', task.tag ? `#${task.tag}` : 'None')}
      {field('Added', when(task.createdAt))}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        <Bouncy accessibilityRole="button" onPress={() => useListSheets.getState().openMove([task.id])} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}>
          <Text style={[styles.chipText, { color: c.ink }]}>Move to…</Text>
        </Bouncy>
        <Bouncy accessibilityRole="button" onPress={() => {
          useTasks.getState().remove(task.id);
          play('remove');
          showToast({ message: 'Task deleted', action: { label: 'Undo', run: useTasks.getState().undoRemove } });
        }} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}>
          <Text style={[styles.chipText, { color: c.danger }]}>Delete</Text>
        </Bouncy>
      </View>
    </ScrollView>
  );
}

export const WIDE = 768;
export const ROOMY = 1200;

/** Shelf folded to a rail: list dots to switch lists, and buttons to unfold or open the calendar. */
function ShelfRail() {
  const c = useTheme();
  const all = useLists((s) => s.lists);
  const lists = useMemo(() => all.filter((l) => l.archivedAt == null), [all]);
  const currentId = useLists((s) => selectCurrent(s)?.id);
  return (
    <View style={[styles.rail, isLedger() ? { borderColor: c.bg, backgroundColor: c.bg } : { borderColor: c.edge, backgroundColor: c.cardAlt }]}>
      <Bouncy accessibilityRole="button" accessibilityLabel="Show your shelf" onPress={() => useUI.getState().setFolded({ shelf: false })} style={[styles.foldBtn, { borderColor: c.edge }]}>
        <Chevron size={14} color={c.ink} />
      </Bouncy>
      {lists.map((l) => (
        <Bouncy key={l.id} accessibilityRole="button" accessibilityLabel={`Open ${l.name}`} aria-selected={l.id === currentId} onPress={() => { useLists.getState().select(l.id); useUI.getState().closeCalendar(); }}
          style={{ width: 20, height: 20, borderRadius: 10, borderWidth: l.id === currentId ? 3 : 1.5, borderColor: c.edge, backgroundColor: listSwatch(l.color, c.mode).fill }} />
      ))}
      <View style={{ flex: 1 }} />
      <Bouncy accessibilityRole="button" accessibilityLabel="Open the calendar" onPress={() => useUI.getState().openCalendar('month', Date.now(), null)} style={[styles.foldBtn, { borderColor: c.edge }]}>
        <CalendarIcon size={17} color={c.ink} />
      </Bouncy>
    </View>
  );
}

function ShelfHead() {
  const c = useTheme();
  return (
    <View style={styles.sideHead}>
      <Text style={[type.title, { color: c.ink, flex: 1 }]} accessibilityRole="header">Your shelf</Text>
      <Bouncy accessibilityRole="button" accessibilityLabel="Fold the shelf" onPress={() => useUI.getState().setFolded({ shelf: true })} style={[styles.foldBtn, { borderColor: c.edge }]}>
        <Chevron dir="left" size={14} color={c.ink} />
      </Bouncy>
    </View>
  );
}

/** The task pad on its own, edge to edge. */
function FullPad() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const area = useVisibleArea(); // web: stay above the on-screen keyboard
  useEscape(() => useUI.getState().setFullPad(false));
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={area ? { marginTop: area.top, height: area.height - insets.top } : { flex: 1 }}>
      <View style={[styles.fullPage, width > 860 && [styles.fullPageWide, { borderColor: c.edge }]]}>
        <ListPane wide={width >= WIDE} detailId={null} full />
      </View>
    </KeyboardAvoidingView>
  );
}

export function TasksScreen() {
  const full = useUI((s) => s.fullPad);
  return full ? <FullPad /> : <Panes />;
}

function Panes() {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const [detailId, setDetailId] = useState<string | null>(null);
  const calendar = useUI((s) => s.calendar);
  const shelfFolded = useUI((s) => s.shelfFolded);
  const sideFolded = useUI((s) => s.sideFolded);
  const date = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const roomy = width >= ROOMY;

  // a task picked in the calendar or the week: open its list, close the calendar, light it up (and show its details)
  const openTask: OpenTask = useCallback((t: Task) => {
    useLists.getState().select(t.listId);
    useUI.getState().closeCalendar();
    useUI.setState({ focusTask: t.id });
    if (roomy) setDetailId(t.id);
  }, [roomy]);

  if (width < WIDE) {
    return (
      <View style={{ flex: 1 }}>
        {calendar ? <View style={[styles.pad, { flex: 1 }]}><CalendarView onOpen={openTask} help /></View> : <ListPane wide={false} detailId={null} />}
      </View>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <Header label={date} />
      <View style={styles.panes}>
        {shelfFolded ? <Charcoal.Provider value><ShelfRail /></Charcoal.Provider> : (
          <ShelfPanel style={[styles.side, isLedger() && styles.sideRoomy]}>
            <ShelfHead />
            <ScrollView style={liftRoom.out} contentContainerStyle={liftRoom.in} showsVerticalScrollIndicator={false}>
              <ShelfBody />
              <MiniCalendar />
            </ScrollView>
          </ShelfPanel>
        )}
        <View style={[styles.main, isLedger() && styles.mainRoomy, (shelfFolded || sideFolded) && styles.mainRoomy, calendar && styles.mainWide]}>
          {calendar ? <CalendarView onOpen={openTask} /> : <ListPane wide detailId={roomy ? detailId : null} onOpen={roomy ? setDetailId : undefined} />}
        </View>
        {roomy ? (sideFolded ? (
          <View style={[styles.rail, { borderColor: c.edge, backgroundColor: c.card }]}>
            <Bouncy accessibilityRole="button" accessibilityLabel="Show the side panel" onPress={() => useUI.getState().setFolded({ side: false })} style={[styles.foldBtn, { borderColor: c.edge }]}>
              <Chevron dir="left" size={14} color={c.ink} />
            </Bouncy>
            <WeekStrip vertical onPress={() => { useUI.getState().setFolded({ side: false }); setDetailId(null); }} />
          </View>
        ) : (
          <View style={[styles.side, styles.details, isLedger() && styles.sideRoomy, { borderColor: c.edge, backgroundColor: c.card }, restShadow(c)]}>
            <Grain strength={0.7} />
            <View style={styles.sideHead}>
              <Text style={[isLedger() ? type.title : type.label, { color: isLedger() ? c.ink : c.muted, flex: 1 }]}>{detailId ? 'Task' : 'Your week'}</Text>
              <Bouncy accessibilityRole="button" accessibilityLabel="Fold the side panel" onPress={() => useUI.getState().setFolded({ side: true })} style={[styles.foldBtn, { borderColor: c.edge }]}>
                <Chevron size={14} color={c.ink} />
              </Bouncy>
            </View>
            {detailId ? (
              <View style={{ flex: 1 }}>
                <View style={{ flex: 1 }}><Details id={detailId} onClose={() => setDetailId(null)} /></View>
                <WeekStrip onPress={() => setDetailId(null)} />
              </View>
            ) : <WeekAgenda onOpen={openTask} />}
          </View>
        )) : null}
      </View>
    </View>
  );
}

const RULE = 28;

const styles = themed({
  fullTop: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 52, paddingLeft: 14, paddingRight: 8, borderBottomWidth: stroke },
  fullTitle: { flex: 1, fontSize: 22, lineHeight: 26 },
  fullExit: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38 },
  fullPad: { flex: 1 },
  // wide screens: a page, not a banner
  fullPage: { flex: 1, width: '100%', maxWidth: 860, alignSelf: 'center' },
  fullPageWide: { borderLeftWidth: stroke, borderRightWidth: stroke },
  fullBar: { paddingHorizontal: 10, paddingVertical: 7, borderBottomWidth: 1 },
  fullTools: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fullTool: { minHeight: 38 },
  sheetFull: { borderWidth: 0, borderRadius: 0 },
  sheetScrollFull: { paddingTop: 14, paddingBottom: 0 },
  writeLine: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 34, paddingRight: 6 },
  lineInput: { flex: 1, minWidth: 0, height: RULE * 2, paddingHorizontal: 0, borderWidth: 0, backgroundColor: 'transparent', fontFamily: font.semibold, fontSize: 18 },
  lineAdd: { minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: stroke, justifyContent: 'center' },
  previewInline: { position: 'relative', bottom: 0, left: 0, alignSelf: 'flex-start', marginLeft: 34, marginRight: 6, marginBottom: 8, right: 0, maxWidth: '88%', flexShrink: 1 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: RULE * 2, paddingLeft: 12 },
  planRowPlain: { paddingLeft: 36, paddingVertical: 8 },
  gripPlain: { marginBottom: 0 },
  planBtn: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  under: { flexGrow: 1, minHeight: RULE },
  around: { ...StyleSheet.absoluteFill },
  newLine: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: stroke, borderStyle: 'dashed', borderRadius: radius.md + 2, paddingHorizontal: 12, minHeight: 60, marginLeft: 22, marginBottom: 10 },
  newBox: { width: 26, height: 26, borderRadius: 8, borderWidth: stroke },
  restOfPage: { flexGrow: 1, minHeight: RULE * 5 },
  pad: { paddingHorizontal: 20 },
  // Ledger: a planner page on two more, its filters as tabs along the top
  pages: { paddingBottom: 6 },
  pagesNarrow: { paddingLeft: 10, paddingRight: 10, paddingBottom: 4 },
  sheetPlain: { marginBottom: LIFT, marginRight: 2 },
  fold: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 26 },
  marginPlain: { position: 'absolute', left: 47, top: 0, bottom: 0, width: 4, borderLeftWidth: 1, borderRightWidth: 1, opacity: 0.65 },
  tabsRow: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 52, paddingLeft: 38, paddingRight: 42, borderBottomWidth: 1, marginBottom: 4 },
  tabsTight: { gap: 9, paddingRight: 38 },
  tabsWide: { gap: 20, height: 66, paddingLeft: 68, paddingRight: 68 },
  second: { position: 'absolute', left: 0, right: 0, bottom: -5, height: 1 },
  pageTab: { minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent', backgroundColor: 'transparent' },
  pageTabText: { fontSize: 15 },
  sheetScrollPlain: { paddingTop: 4, paddingRight: 24, paddingBottom: 0 },
  sheetScrollPlainNarrow: { paddingTop: 4, paddingRight: 10 },
  composerPlain: { borderWidth: 0, backgroundColor: 'transparent', padding: 0, gap: 8 },
  titlePlain: { fontFamily: font.bold, fontSize: 38, lineHeight: 44 },
  headPhone: { gap: 8, marginTop: 2 },
  sideRoomy: { padding: 20 },
  padWide: { paddingHorizontal: 4 },
  titleWrap: { marginTop: 10, zIndex: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  titleBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  title: { fontFamily: font.black, fontSize: 34, lineHeight: 39, letterSpacing: -0.8, flexShrink: 1 },
  chev: { fontFamily: font.black, fontSize: 18 },
  newPill: { paddingHorizontal: 10 },
  titleNarrow: { fontSize: 30, lineHeight: 35 },
  iconPill: { width: 34, height: 34, borderRadius: 17, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  inRow: { alignItems: 'center' },
  iconNamed: { width: 'auto', flexDirection: 'row', gap: 6, paddingHorizontal: 12 },
  orderToggle: { flexDirection: 'row', gap: 4, marginLeft: 'auto', alignItems: 'center' },
  orderChip: { minHeight: 28, paddingHorizontal: 9, borderRadius: radius.pill, borderWidth: 1.5, justifyContent: 'center' },
  orderText: { fontFamily: font.bold, fontSize: 11 },
  timeBtn: { marginLeft: 0, minHeight: 34, justifyContent: 'center', paddingHorizontal: 11 },
  breakBtn: { paddingHorizontal: 12, paddingVertical: 6 },
  keepBtn: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 8 },
  grip: { width: 22, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', marginBottom: 10 },
  dragRow: { flexDirection: 'row', alignItems: 'stretch' },
  dropLine: { position: 'absolute', left: 0, right: 0, height: 5, borderRadius: 3, borderWidth: 1 },
  dropNote: { position: 'absolute', top: 4, alignSelf: 'center', borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 },
  rail: { width: 46, borderWidth: stroke, borderRadius: radius.lg, paddingVertical: 10, alignItems: 'center', gap: 12, marginBottom: 6 },
  foldBtn: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  sideHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  pill: { minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: stroke, justifyContent: 'center' },
  menu: { position: 'absolute', top: '100%', right: 0, marginTop: 6, minWidth: 180, borderWidth: stroke, borderRadius: 14, paddingVertical: 6, zIndex: 11 },
  menuItem: { paddingVertical: 9, paddingHorizontal: 16 },
  menuText: { fontFamily: font.bold, fontSize: 14 },
  selectBar: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, marginTop: 16, marginBottom: 14 },
  sheetPadWide: { paddingLeft: 0, paddingRight: 5 },
  // phones: the pad runs nearly edge to edge, and the drag handles sit in its margin, left of the pink line
  sheetPadNarrow: { paddingLeft: 10, paddingRight: 15, paddingBottom: 4 },
  marginNarrow: { left: 26 },
  sheetScrollNarrow: { paddingTop: 12, paddingLeft: 2, paddingRight: 6 },
  composerNarrow: { paddingLeft: 10, paddingRight: 15 },
  composerWide: { paddingLeft: 0, paddingRight: 5 },
  panes: { flex: 1, flexDirection: 'row', gap: 20, paddingHorizontal: 20, paddingTop: 12 },
  side: { width: 280, borderWidth: stroke, borderRadius: radius.lg, padding: 14, marginBottom: 6 },
  details: { width: 300 },
  main: { flex: 1, maxWidth: 640 },
  mainWide: { maxWidth: 1100 },
  mainRoomy: { maxWidth: 860 },
  detailList: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  sheetPad: { flex: 1, paddingLeft: 16, paddingRight: 21, paddingBottom: 6 },
  sheet: { flex: 1, borderWidth: stroke, borderRadius: radius.lg, overflow: 'hidden' },
  margin: { position: 'absolute', left: 16, top: 0, bottom: 0, width: 2, opacity: 0.8 },
  holes: { position: 'absolute', top: 7, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 40 },
  hole: { width: 11, height: 11, borderRadius: 6, borderWidth: 1.5 },
  sheetScroll: { flexGrow: 1, paddingTop: 28, paddingLeft: 24, paddingRight: 8, paddingBottom: 12 },
  lines: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  line: { height: RULE, borderBottomWidth: 1 },
  track: { height: 14, borderWidth: stroke, borderRadius: radius.pill, marginTop: 16, overflow: 'hidden', padding: 0 },
  trackSlim: { flex: 1, height: 12, marginTop: 0 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingLeft: 38, paddingRight: 7, borderBottomWidth: 1.5 },
  stripText: { fontFamily: font.bold, fontSize: 15 },
  expander: { width: 38, height: 38, borderRadius: 19, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  toolText: { fontFamily: font.black, fontSize: 20, lineHeight: 24 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.pill, overflow: 'hidden' },
  chips: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 14, flexWrap: 'wrap' },
  chipsNarrow: { gap: 6, marginTop: 10, marginBottom: 10 },
  chipNarrow: { paddingHorizontal: 10, minHeight: 38 },
  chipTiny: { paddingHorizontal: 7 },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: stroke, justifyContent: 'center' },
  chipText: { fontFamily: font.bold, fontSize: 14 },
  empty: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.lg, padding: 24, marginTop: 4 },
  composerWrap: { paddingLeft: 16, paddingRight: 21, paddingTop: 10, paddingBottom: 4 },
  preview: { position: 'absolute', bottom: '100%', left: 16, zIndex: 2, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', rowGap: 6, borderWidth: stroke, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5, marginBottom: -4, marginLeft: 6, maxWidth: '94%' },
  previewNarrow: { left: 10, right: 15, marginLeft: 0, maxWidth: undefined, paddingHorizontal: 10 },
  previewWide: { left: 0, marginLeft: 0 },
  previewText: { fontFamily: font.bold, fontSize: 12 },
  previewGrow: { flexShrink: 1 },
  composer: { flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: stroke, borderRadius: radius.pill, padding: 5 },
  input: { flex: 1, minWidth: 0, height: 46, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 16, fontFamily: font.medium, fontSize: 16 },
  add: { width: 46, height: 46, borderRadius: 23, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  plus: { fontFamily: font.black, fontSize: 28, lineHeight: 30 },
});
