import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePersistentState } from '../store/drafts';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useShallow } from 'zustand/react/shallow';
import { Header } from '../components/Header';
import { Bouncy } from '../components/Bouncy';
import { TaskItem } from '../components/TaskItem';
import { ListDot, ShelfBody, TextLink, useListSheets } from '../components/Shelf';
import { useLists, selectCurrent } from '../store/lists';
import { useFooterScroll } from '../components/Footer';
import { useTourTarget } from '../components/tour';
import { useTheme } from '../theme/useTheme';
import { font, motion, radius, stroke, type } from '../theme/tokens';
import { useTasks, visibleTasks, isToday, type TaskFilter } from '../store/tasks';
import { useUI } from '../store/ui';
import { formatDue, isItemList, parseTask, splitTasks } from '../lib/parseTask';
import { useNow } from "../lib/useNow";

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? 'Up late.' : h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.';
}

function Progress({ value }: { value: number }) {
  const c = useTheme();
  const heroFill = useUI((s) => s.heroFill); // in light mode the bar takes the colors picked in the color panel
  const barColors = c.mode === 'dark' ? c.gradient : (heroFill as unknown as readonly [string, string, ...string[]]);
  const v = useSharedValue(0);
  const [w, setW] = useState(0);
  useEffect(() => { v.value = withSpring(value, motion.spring); }, [value, v]);
  const fill = useAnimatedStyle(() => ({ width: Math.max(0, v.value * (w - 4)) }));
  return (
    <View
      ref={useTourTarget('tasks.progress')}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={[styles.track, { borderColor: c.edge, backgroundColor: c.card }]}
    >
      <Animated.View style={[styles.fill, fill]}>
        <LinearGradient colors={barColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

type PaneProps = { wide: boolean; detailId: string | null; onOpen?: (id: string) => void };

function ListPane({ wide, detailId, onOpen }: PaneProps) {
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
  const filtersRef = useTourTarget('tasks.filters');
  const now = useNow();
  const onScroll = useFooterScroll();
  const [lines, setLines] = useState(20);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  // leaving a list ends select mode (derived during render, so there's no extra pass)
  const [selFor, setSelFor] = useState(listId);
  if (selFor !== listId) { setSelFor(listId); setSelecting(false); setPicked([]); }

  const mine = useMemo(() => tasks.filter((t) => t.listId === listId), [tasks, listId]);
  const list = useMemo(() => visibleTasks(mine, filter, now), [mine, filter, now]);
  const done = mine.filter((t) => t.done).length;
  const total = mine.length;
  const todayCount = mine.filter((t) => !t.done && (isToday(t.due) || (t.due !== null && t.due < now))).length;
  const itemList = isItemList(current?.name ?? '');
  const pieces = useMemo(() => splitTasks(text, { itemList }), [text, itemList]);
  const composer = useRef<TextInputInstance>(null);
  const preview = pieces.length === 1 ? parseTask(pieces[0]) : null;
  const hasExtras = pieces.length > 1 || (preview && (preview.due || preview.tag || preview.priority === 'high'));

  // new tasks light up briefly and scroll into view, since the smart order can place them further down
  const scroller = useRef<ScrollViewInstance>(null);
  const rowY = useRef(new Map<string, number>());
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    if (!fresh.length) return;
    const scroll = setTimeout(() => {
      const ys = fresh.map((id) => rowY.current.get(id)).filter((y): y is number => y != null);
      if (ys.length) scroller.current?.scrollTo({ y: Math.max(0, Math.min(...ys) - 12), animated: true });
    }, 80);
    const clear = setTimeout(() => setFresh([]), 1800);
    return () => { clearTimeout(scroll); clearTimeout(clear); };
  }, [fresh]);

  const submit = () => {
    const made = addMany(pieces, listId);
    // stay in the field, so items can go in one after another (the + button would otherwise take the focus, and
    // the web blurs a field just after Enter)
    composer.current?.focus();
    requestAnimationFrame(() => composer.current?.focus());
    if (!made.length) return;
    setText('');
    if (filter !== 'all') setFilter('all');
    setFresh(made.map((t) => t.id));
    if (made.length > 1) showToast({ message: `Added ${made.length} tasks to ${current?.name ?? 'this list'}` });
  };

  const onDelete = useCallback((id: string) => {
    remove(id);
    showToast({ message: 'Task deleted', action: { label: 'Undo', run: undoRemove } });
  }, [remove, showToast, undoRemove]);

  const onSelect = useCallback((id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])), []);
  const endSelect = () => { setSelecting(false); setPicked([]); };
  const allPicked = list.length > 0 && list.every((t) => picked.includes(t.id));

  const menu = (run: () => void) => () => { setMenuOpen(false); run(); };
  const lists = useLists.getState();
  const menuItems: { label: string; danger?: boolean; run: () => void }[] = current ? [
    { label: 'Edit list', run: () => useListSheets.getState().openEditor(current.id) },
    { label: 'Duplicate', run: () => { const r = lists.duplicate(current.id); showToast({ message: r.ok ? `Copied "${current.name}"` : r.reason }); } },
    { label: 'Save to shelf', run: () => {
      const r = useLists.getState().archive(current.id);
      if (r.ok) useUI.getState().flashShelf(current.id);
      showToast(r.ok ? { message: `"${current.name}" is on the shelf`, action: { label: 'Undo', run: () => useLists.getState().restore(current.id) } } : { message: r.reason });
    } },
    { label: 'Delete list', danger: true, run: () => {
      const r = useLists.getState().remove(current.id);
      showToast(r.ok ? { message: `Deleted "${current.name}" and its ${total === 1 ? 'task' : 'tasks'}`, action: { label: 'Undo', run: useLists.getState().undoRemove } } : { message: r.reason });
    } },
  ] : [];

  const filters: { key: TaskFilter; label: string }[] = [
    { key: 'all', label: `All ${total}` },
    { key: 'today', label: `Today ${todayCount}` },
    { key: 'done', label: `Done ${done}` },
  ];

  const headline = total === 0 ? 'A clean slate.' : done === total ? 'All done.' : `${done} of ${total} done.`;
  const pad = wide ? styles.padWide : styles.pad;

  return (
    <View style={{ flex: 1 }}>
      {menuOpen ? <Pressable style={[StyleSheet.absoluteFill, { zIndex: 9 }]} onPress={() => setMenuOpen(false)} accessibilityLabel="Close menu" /> : null}
      <View style={[pad, styles.titleWrap]}>
        <View style={styles.titleRow}>
          <Pressable
            disabled={wide}
            onPress={() => openShelf(true)}
            accessibilityRole={wide ? 'header' : 'button'}
            accessibilityLabel={wide ? current?.name : `${current?.name ?? 'List'}. Open your shelf of lists`}
            style={styles.titleBtn}
          >
            <ListDot color={current?.color ?? 'violet'} size={16} />
            <Text style={[styles.title, { color: c.ink }]} numberOfLines={1}>{current?.emoji ? `${current.emoji} ` : ''}{current?.name ?? 'Tasks'}</Text>
            {wide ? null : <Text style={[styles.chev, { color: c.ink }]}>▾</Text>}
          </Pressable>
          <Bouncy accessibilityRole="button" accessibilityLabel="New list" onPress={() => { setMenuOpen(false); useListSheets.getState().openEditor(); }}
            style={[styles.pill, styles.newPill, { borderColor: c.edge, backgroundColor: c.lime }]}>
            <Text style={[styles.chipText, { color: c.onAccent }]}>+ List</Text>
          </Bouncy>
          <Bouncy accessibilityRole="button" onPress={() => (selecting ? endSelect() : (setSelecting(true), setMenuOpen(false)))}
            style={[styles.pill, { borderColor: c.edge, backgroundColor: selecting ? c.ink : c.card }]}>
            <Text style={[styles.chipText, { color: selecting ? c.inverseInk : c.ink }]}>{selecting ? 'Done' : 'Select'}</Text>
          </Bouncy>
          <Bouncy accessibilityRole="button" accessibilityLabel="List actions" aria-expanded={menuOpen} onPress={() => setMenuOpen(!menuOpen)}
            style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}>
            <Text style={[styles.chipText, { color: c.ink }]}>···</Text>
          </Bouncy>
          {menuOpen ? (
            <Animated.View entering={FadeIn.duration(motion.fast)} style={[styles.menu, { backgroundColor: c.card, borderColor: c.edge, boxShadow: `4px 4px 0px ${c.edge}` }]} role="menu">
              {menuItems.map((m) => (
                <Pressable key={m.label} role="menuitem" onPress={menu(m.run)} style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: c.cardAlt }]}>
                  <Text style={[styles.menuText, { color: m.danger ? c.danger : c.ink }]}>{m.label}</Text>
                </Pressable>
              ))}
            </Animated.View>
          ) : null}
        </View>
        <Text style={[type.title, { color: c.violet, marginTop: 2 }]}>{greeting()} {headline}</Text>
      </View>
      <View style={pad}>
        <Progress value={total ? done / total : 0} />
        {selecting ? (
          <View style={[styles.selectBar, { backgroundColor: c.ink }]}>
            <Text style={[styles.chipText, { color: c.inverseInk, flex: 1 }]}>{picked.length} selected</Text>
            <TextLink color={c.inverseInk} onPress={() => setPicked(allPicked ? [] : list.map((t) => t.id))}>{allPicked ? 'Select none' : 'Select all'}</TextLink>
            <TextLink color={c.lime} onPress={() => { if (picked.length) useListSheets.getState().openMove(picked, endSelect); }}>Move to…</TextLink>
            <TextLink color={c.coral} onPress={() => {
              if (!picked.length) return;
              removeMany(picked);
              showToast({ message: `Deleted ${picked.length} ${picked.length === 1 ? 'task' : 'tasks'}`, action: { label: 'Undo', run: undoBatch } });
              endSelect();
            }}>Delete</TextLink>
          </View>
        ) : (
        <View ref={filtersRef} style={styles.chips} accessibilityRole="radiogroup">
          {filters.map((f) => {
            const on = f.key === filter;
            return (
              <Bouncy key={f.key} accessibilityRole="radio" accessibilityLabel={f.label} aria-checked={on} onPress={() => setFilter(f.key)}
                style={[styles.chip, { borderColor: c.edge, backgroundColor: on ? c.ink : c.card }]}>
                <Text style={[styles.chipText, { color: on ? c.inverseInk : c.ink }]}>{f.label}</Text>
              </Bouncy>
            );
          })}
          {filter === 'done' && done > 0 ? (
            <Bouncy onPress={() => { const n = clearDone(listId); showToast({ message: `Cleared ${n} finished ${n === 1 ? 'task' : 'tasks'}` }); }}
              accessibilityRole="button" style={[styles.chip, { borderColor: c.edge, marginLeft: 'auto' }]}>
              <Text style={[styles.chipText, { color: c.danger }]}>Clear</Text>
            </Bouncy>
          ) : null}
        </View>
        )}
      </View>

      {/* notepad page: ruled lines scroll with the list; the composer sits below it, pinned above the tab bar */}
      <View style={[styles.pad, styles.sheetPad, wide && styles.sheetPadWide]}>
        <View style={[styles.sheet, { backgroundColor: c.paper, borderColor: c.edge, boxShadow: `5px 5px 0px ${c.edge}` }]}>
          <View style={[styles.margin, { backgroundColor: c.pink }]} aria-hidden />
          <ScrollView
            ref={scroller}
            style={{ flex: 1 }}
            contentContainerStyle={styles.sheetScroll}
            keyboardShouldPersistTaps="handled"
            onScroll={onScroll}
            scrollEventThrottle={32}
            onContentSizeChange={(_, h) => setLines(Math.ceil(h / RULE) + 1)}
          >
            <View style={[styles.lines, { pointerEvents: 'none' }]} aria-hidden>
              {Array.from({ length: lines }, (_, i) => <View key={i} style={[styles.line, { borderColor: c.rule }]} />)}
            </View>
            <View ref={useTourTarget('tasks.list')} style={{ minHeight: 60 }}>
              {list.map((t, i) => (
                <View key={t.id} onLayout={(e) => { rowY.current.set(t.id, e.nativeEvent.layout.y); }}>
                  <TaskItem now={now} tourRef={i === 0 ? firstRef : undefined} task={t} onToggle={toggle} onDelete={onDelete} onRename={rename} onPriority={cyclePriority}
                    selecting={selecting} selected={picked.includes(t.id)} onSelect={onSelect} onOpen={onOpen} active={t.id === detailId || fresh.includes(t.id)} />
                </View>
              ))}
              {list.length === 0 ? (
                <Animated.View entering={FadeIn} style={[styles.empty, { borderColor: c.muted }]}>
                  <Text style={[type.title, { color: c.ink, textAlign: 'center' }]}>
                    {filter === 'done' ? 'Nothing finished yet' : filter === 'today' ? 'Nothing due today' : 'No tasks yet'}
                  </Text>
                  <Text style={[type.small, { color: c.muted, textAlign: 'center', marginTop: 6 }]}>
                    {filter === 'done' ? 'Checked-off tasks will land here.' : 'Add one below. Try "Water plants tonight".'}
                  </Text>
                </Animated.View>
              ) : null}
            </View>
          </ScrollView>
          <View style={[styles.holes, { pointerEvents: 'none' }]} aria-hidden>
            {[0, 1, 2, 3].map((i) => <View key={i} style={[styles.hole, { backgroundColor: c.bg, borderColor: c.edge }]} />)}
          </View>
        </View>
      </View>
      <View style={[styles.composerWrap, wide && styles.composerWide]}>
        {hasExtras ? (
          <Animated.View entering={FadeIn.duration(motion.fast)} exiting={FadeOut.duration(motion.fast)} style={[styles.preview, { backgroundColor: c.lime, borderColor: c.edge }]}>
            <Text style={[styles.previewText, { color: c.onAccent }]} numberOfLines={1} accessibilityLiveRegion="polite">
              {pieces.length > 1
                ? `Adds ${pieces.length} tasks`
                : [preview!.due ? `⏰ ${formatDue(preview!.due)}` : null, preview!.tag ? `#${preview!.tag}` : null, preview!.priority === 'high' ? 'High priority' : null].filter(Boolean).join('  ·  ')}
            </Text>
          </Animated.View>
        ) : null}
        <View ref={useTourTarget('tasks.composer')} style={[styles.composer, { backgroundColor: c.taupe, borderColor: c.edge, boxShadow: `3px 3px 0px ${c.edge}` }]}>
          <TextInput
            ref={composer}
            value={text}
            onChangeText={setText}
            onSubmitEditing={submit}
            placeholder={`Add to ${current?.name ?? 'this list'}… ${itemList ? '"milk, eggs, bread"' : '"call mom 5pm"'}`}
            placeholderTextColor={c.muted}
            returnKeyType="done"
            submitBehavior="submit"
            blurOnSubmit={false}
            accessibilityLabel={`New task in ${current?.name ?? 'this list'}`}
            style={[styles.input, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          />
          <Bouncy
            accessibilityRole="button"
            accessibilityLabel="Add task"
            aria-disabled={!text.trim()}
            onPress={submit}
            style={[styles.add, { backgroundColor: text.trim() ? c.coral : c.cardAlt, borderColor: c.edge }]}
          >
            <Text style={[styles.plus, { color: c.onAccent }]}>+</Text>
          </Bouncy>
        </View>
      </View>
    </View>
  );
}

/** Desktop: everything about the selected task. */
function Details({ id }: { id: string | null }) {
  const c = useTheme();
  const currentId = useLists((s) => selectCurrent(s)?.id);
  // only tasks on the open list show here, so switching lists clears the pane
  const task = useTasks((s) => s.tasks.find((t) => t.id === id && t.listId === currentId));
  const list = useLists((s) => s.lists.find((l) => l.id === task?.listId));
  const showToast = useUI((s) => s.showToast);
  if (!task) {
    return <Text style={[type.small, { color: c.muted, marginTop: 6 }]}>Pick a task to see its details here.</Text>;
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
      <Text style={[type.label, { color: c.muted }]}>Task</Text>
      <Text style={[type.title, { color: c.ink, marginTop: 4, marginBottom: 14 }]}>{task.title}</Text>
      {field('List', (
        <View style={[styles.detailList]}>
          <ListDot color={list?.color ?? 'violet'} size={10} />
          <Text style={[type.body, { color: c.ink }]}>{list?.name ?? '—'}</Text>
        </View>
      ))}
      {field('Status', task.done ? `Done ${when(task.completedAt)}` : 'Open')}
      {field('Due', task.due ? formatDue(task.due) : 'No due date')}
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

export function TasksScreen() {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const [detailId, setDetailId] = useState<string | null>(null);
  const date = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  if (width < WIDE) {
    return (
      <View style={{ flex: 1 }}>
        <Header label={date} />
        <ListPane wide={false} detailId={null} />
      </View>
    );
  }
  const roomy = width >= ROOMY;
  return (
    <View style={{ flex: 1 }}>
      <Header label={date} />
      <View style={styles.panes}>
        <View style={[styles.side, { borderColor: c.edge, backgroundColor: c.cardAlt }]}>
          <Text style={[type.title, { color: c.ink, marginBottom: 10 }]} accessibilityRole="header">Your shelf</Text>
          <ScrollView showsVerticalScrollIndicator={false}><ShelfBody /></ScrollView>
        </View>
        <View style={styles.main}>
          <ListPane wide detailId={roomy ? detailId : null} onOpen={roomy ? setDetailId : undefined} />
        </View>
        {roomy ? (
          <View style={[styles.side, styles.details, { borderColor: c.edge, backgroundColor: c.card }]}>
            <Details id={detailId} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const RULE = 28;

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  padWide: { paddingHorizontal: 4 },
  titleWrap: { marginTop: 10, zIndex: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  titleBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  title: { fontFamily: font.black, fontSize: 30, lineHeight: 34, letterSpacing: -0.8, flexShrink: 1 },
  chev: { fontFamily: font.black, fontSize: 18 },
  newPill: { paddingHorizontal: 10 },
  pill: { minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: stroke, justifyContent: 'center' },
  menu: { position: 'absolute', top: '100%', right: 0, marginTop: 6, minWidth: 180, borderWidth: stroke, borderRadius: 14, paddingVertical: 6, zIndex: 11 },
  menuItem: { paddingVertical: 9, paddingHorizontal: 16 },
  menuText: { fontFamily: font.bold, fontSize: 14 },
  selectBar: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, marginTop: 16, marginBottom: 14 },
  sheetPadWide: { paddingLeft: 0, paddingRight: 5 },
  composerWide: { paddingLeft: 0, paddingRight: 5 },
  panes: { flex: 1, flexDirection: 'row', gap: 20, paddingHorizontal: 20, paddingTop: 12 },
  side: { width: 280, borderWidth: stroke, borderRadius: radius.lg, padding: 14, marginBottom: 6 },
  details: { width: 300 },
  main: { flex: 1, maxWidth: 640 },
  detailList: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  sheetPad: { flex: 1, paddingLeft: 16, paddingRight: 21, paddingBottom: 6 },
  sheet: { flex: 1, borderWidth: stroke, borderRadius: radius.lg, overflow: 'hidden' },
  margin: { position: 'absolute', left: 16, top: 0, bottom: 0, width: 2, opacity: 0.8 },
  holes: { position: 'absolute', top: 7, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 40 },
  hole: { width: 11, height: 11, borderRadius: 6, borderWidth: 1.5 },
  sheetScroll: { flexGrow: 1, paddingTop: 28, paddingLeft: 24, paddingRight: 8, paddingBottom: 12 },
  lines: { position: 'absolute', top: 0, left: 0, right: 0 },
  line: { height: RULE, borderBottomWidth: 1 },
  track: { height: 14, borderWidth: stroke, borderRadius: radius.pill, marginTop: 16, overflow: 'hidden', padding: 0 },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: radius.pill, overflow: 'hidden' },
  chips: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 14, flexWrap: 'wrap' },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: stroke, justifyContent: 'center' },
  chipText: { fontFamily: font.bold, fontSize: 13 },
  empty: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.lg, padding: 24, marginTop: 4 },
  composerWrap: { paddingLeft: 16, paddingRight: 21, paddingTop: 10 },
  preview: { position: 'absolute', bottom: '100%', left: 16, zIndex: 2, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5, marginBottom: -4, marginLeft: 6 },
  previewText: { fontFamily: font.bold, fontSize: 12 },
  composer: { flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: stroke, borderRadius: radius.pill, padding: 5 },
  input: { flex: 1, height: 46, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 18, fontFamily: font.medium, fontSize: 15 },
  add: { width: 46, height: 46, borderRadius: 23, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  plus: { fontFamily: font.black, fontSize: 28, lineHeight: 30 },
});
