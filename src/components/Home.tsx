import { useMemo, type ReactNode } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { WeekAgenda, type OpenTask } from './Calendar';
import { useEventDays } from './CalendarExtras';
import { Header } from './Header';
import { Books, Calc, CalendarIcon, Folder, ListCheck, Page } from './Icons';
import { makeNote } from './NewNote';
import { useTourTarget } from './tour';
import { newList, SheetFrame, ShelfBody } from './Shelf';
import { addDays, dayKey, startOfDay } from '../lib/calendar';
import { isSheet } from '../lib/noteForm';
import { useNow } from '../lib/useNow';
import { useLists } from '../store/lists';
import { useNotes } from '../store/notes';
import { useTasks } from '../store/tasks';
import { useUI } from '../store/ui';
import { isLedger } from '../theme/look';
import { liftRoom, themed } from '../theme/styles';
import { font, PHONE, radius, stroke, type } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/** From this width the shelf and your week sit beside the question; below it, two buttons open them. */
export const HOME_WIDE = 1080;

const openTasks = () => useUI.getState().setTab('tasks');
const openTask: OpenTask = (t) => {
  useLists.getState().select(t.listId);
  openTasks();
  useUI.setState({ focusTask: t.id });
};

/** "What would you like to do?": the page after the landing. Nothing is open yet; everything starts from here. */
export function Home() {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= HOME_WIDE;
  const phone = width < PHONE;
  const plain = isLedger(); // Ledger draws rules between things instead of boxes around them
  const now = useNow();
  const tasks = useTasks((s) => s.tasks);
  const lists = useLists((s) => s.lists);
  const notes = useNotes((s) => s.notes);
  const due = useMemo(() => {
    const active = new Set(lists.filter((l) => l.archivedAt == null).map((l) => l.id));
    const end = addDays(startOfDay(now), 7);
    return tasks.filter((t) => !t.done && t.due != null && t.due < end && active.has(t.listId)).length;
  }, [tasks, lists, now]);
  const events = useEventDays().get(dayKey(now))?.length ?? 0;
  const docs = useMemo(() => notes.filter(isSheet).length, [notes]);

  const actionsRef = useTourTarget('home.actions');
  const quicksRef = useTourTarget('home.quicks');
  const shelfRef = useTourTarget('home.shelf');
  const weekRef = useTourTarget('home.week');
  const peeksRef = useTourTarget('home.peeks');

  const row = (name: string, say: string, icon: ReactNode, open: () => void) => (
    <Bouncy key={name} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={say ? `${name}, ${say}` : name} onPress={open}
      style={[styles.action, { borderColor: c.edge, backgroundColor: c.card }, plain && [styles.ruled, { backgroundColor: 'transparent' }]]}>
      {icon}
      <Text style={[styles.actionText, { color: c.ink }]}>{name}</Text>
      {say ? <Text style={[type.label, styles.count, { color: c.muted }]}>{say}</Text> : null}
    </Bouncy>
  );
  const quick = (name: string, run: () => void) => (
    <Bouncy key={name} accessibilityRole="button" onPress={run} style={[styles.quick, phone && styles.quickPhone, { borderColor: c.edge, backgroundColor: c.card }]}>
      <Text style={[styles.quickText, phone && styles.quickTextPhone, { color: c.ink }]} numberOfLines={1}>{name}</Text>
    </Bouncy>
  );
  const peek = (name: string, icon: ReactNode, open: () => void) => (
    <Bouncy accessibilityRole="button" accessibilityLabel={`Open ${name === 'Shelf' ? 'your shelf' : 'your week'}`} onPress={open} style={[styles.peek, { borderColor: c.edge, backgroundColor: c.card }]}>
      {icon}
      <Text style={[styles.quickText, { color: c.ink }]}>{name}</Text>
    </Bouncy>
  );

  const middle = (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.middle} showsVerticalScrollIndicator={false}>
      <View style={styles.ask}>
        <Text accessibilityRole="header" style={[styles.question, phone && styles.questionPhone, { color: c.ink }]}>What would you like to do?</Text>
        <View ref={actionsRef} style={plain ? [styles.rules, { borderColor: c.edge }] : { gap: 10 }}>
          {row('Tasks', due ? `${due} due this week` : '', <ListCheck size={22} color={c.ink} />, openTasks)}
          {row('Calendar', events ? `${events} ${events === 1 ? 'event' : 'events'} today` : '', <CalendarIcon size={22} color={c.ink} />, () => useUI.getState().openCalendar('month', Date.now(), null))}
          {row('Calc', '', <Calc size={22} color={c.ink} />, () => useUI.getState().setTab('calc'))}
          {row('Notes', notes.length > docs ? String(notes.length - docs) : '', <Page size={22} color={c.ink} />, () => useUI.getState().setTab('notes'))}
          {row('Docs', docs ? String(docs) : '', <Folder size={22} color={c.ink} />, () => useUI.getState().setTab('docs'))}
        </View>
        <View ref={quicksRef} style={styles.quicks}>
          {quick('Plan a trip', () => makeNote('itinerary'))}
          {quick('Write a list', newList)}
          {quick('Split a bill', () => makeNote('split'))}
        </View>
      </View>
    </ScrollView>
  );
  const pane = (title: string, side: 'left' | 'right', body: ReactNode) => (
    <View ref={side === 'left' ? shelfRef : weekRef} style={[styles.pane, { borderColor: c.edge, backgroundColor: side === 'left' ? c.cardAlt : c.card },
      plain && [styles.panePlain, side === 'left' ? { borderRightWidth: 1, paddingRight: 20 } : { borderLeftWidth: 1, paddingLeft: 20 }]]}>
      <Text style={[type.title, { color: c.ink, marginBottom: 12 }]} accessibilityRole="header">{title}</Text>
      {body}
    </View>
  );
  const date = new Date(now).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <View style={{ flex: 1 }}>
      <Header label={date} />
      {wide ? (
        <View style={styles.panes}>
          {pane('Your shelf', 'left', <ScrollView style={liftRoom.out} contentContainerStyle={liftRoom.in} showsVerticalScrollIndicator={false}><ShelfBody onPicked={openTasks} /></ScrollView>)}
          {middle}
          {pane('Your week', 'right', <WeekAgenda onOpen={openTask} />)}
        </View>
      ) : (<>
        {middle}
        <View ref={peeksRef} style={styles.peeks}>
          {peek('Shelf', <Books size={20} color={c.ink} />, () => useUI.getState().setShelfOpen(true))}
          {peek('Your week', <CalendarIcon size={20} color={c.ink} />, () => useUI.getState().setWeekOpen(true))}
        </View>
      </>)}
    </View>
  );
}

/** Phones and tablets: your week, over the home page. Rendered once at the app root. */
export function WeekSheetHost() {
  const open = useUI((s) => s.weekOpen);
  if (!open) return null;
  return <SheetFrame title="Your week" onClose={() => useUI.getState().setWeekOpen(false)}><WeekAgenda onOpen={openTask} /></SheetFrame>;
}

const styles = themed({
  panes: { flex: 1, flexDirection: 'row', gap: 24, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  pane: { width: 280, borderWidth: stroke, borderRadius: radius.lg, padding: 14 },
  panePlain: { borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent', paddingHorizontal: 0 },
  middle: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 20 },
  ask: { width: '100%', maxWidth: 470 },
  question: { fontFamily: font.black, fontSize: 40, lineHeight: 44, letterSpacing: -1, marginBottom: 22, maxWidth: 340 },
  questionPhone: { fontSize: 33, lineHeight: 37, marginBottom: 18, maxWidth: 270 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 16, borderWidth: stroke, borderRadius: radius.lg },
  rules: { borderTopWidth: 1 },
  ruled: { borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, paddingHorizontal: 4 },
  actionText: { flex: 1, fontFamily: font.bold, fontSize: 19, lineHeight: 25 },
  count: { textTransform: 'none' },
  quicks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  quick: { minHeight: 44, paddingHorizontal: 15, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  quickPhone: { flexGrow: 1, paddingHorizontal: 6 },
  quickText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  quickTextPhone: { fontSize: 14 },
  peeks: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10 },
  peek: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: stroke, borderRadius: radius.pill },
});
