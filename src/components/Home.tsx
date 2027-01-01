import { useMemo, type ReactNode } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Bouncy } from './Bouncy';
import { WeekAgenda, type OpenTask } from './Calendar';
import { useEventDays } from './CalendarExtras';
import { Header } from './Header';
import { Grain } from './Grain';
import { Bill, Books, Calc, CalendarIcon, Folder, ListCheck, Page, Place, Swap } from './Icons';
import { ShelfPanel } from './Paper';
import { makeNote } from './NewNote';
import { useTourTarget } from './tour';
import { newList, SheetFrame, ShelfBody } from './Shelf';
import { addDays, dayKey, startOfDay } from '../lib/calendar';
import { isSheet } from '../lib/noteForm';
import { useNow } from '../lib/useNow';
import { useLists } from '../store/lists';
import { useRates } from '../store/rates';
import { useNotes } from '../store/notes';
import { useTasks } from '../store/tasks';
import { useUI } from '../store/ui';
import { isLedger } from '../theme/look';
import { liftRoom, restShadow, themed } from '../theme/styles';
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

const BOOK = require('../../assets/ledger-book.webp') as number;

/** Ledger: the question over a leather book, which fades into the frame behind the words. */
function Frame({ phone, short }: { phone: boolean; short: boolean }) {
  const c = useTheme();
  const page = c.mode === 'dark' ? '#24211E' : '#EFECE5';
  const size = phone ? 430 : short ? 520 : 640;
  const clear = `${page}00`;
  const mask = 'radial-gradient(circle at 56% 46%, #000 44%, transparent 69%)';
  return (
    <View style={[styles.frame, { height: phone ? 236 : short ? 236 : 318, borderColor: c.edge, backgroundColor: page }]}>
      <View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, overflow: 'hidden', right: phone ? -112 : -96, top: -size * 0.2, opacity: c.mode === 'dark' ? 0.82 : 1, ...(Platform.OS === 'web' ? { maskImage: mask, WebkitMaskImage: mask } : null) } as object}>
        <Image source={BOOK} accessible={false} alt="" style={{ position: 'absolute', width: size * 1.18, height: size * 1.18, left: -size * 0.09, top: -size * 0.112 }} />
      </View>
      <LinearGradient colors={[clear, `${page}CC`, page]} locations={[0.46, 0.7, 0.86]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[page, `${page}BF`, clear]} locations={[0.2, 0.4, 0.62]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      <Grain strength={0.8} />
      <Text accessibilityRole="header" style={[styles.framed, phone && styles.framedPhone, { color: c.ink }]}>What would you like to do?</Text>
    </View>
  );
}

/** "What would you like to do?": the page after the landing. Nothing is open yet; everything starts from here. */
export function Home() {
  const c = useTheme();
  const { width, height } = useWindowDimensions();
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

  const minimal = useUI((s) => s.minimal);
  const mark = plain ? c.violet : c.ink;
  const row = (name: string, say: string, icon: ReactNode, open: () => void) => (
    <Bouncy key={name} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={say ? `${name}, ${say}` : name} onPress={open}
      style={[styles.action, { borderColor: c.edge, backgroundColor: c.card }, plain && [styles.ruled, { borderColor: c.rule, backgroundColor: 'transparent' }, name === 'Docs' && { borderBottomWidth: 0 }]]}>
      {icon}
      <Text style={[styles.actionText, { color: c.ink }]}>{name}</Text>
      {say ? <Text style={[type.label, styles.count, { color: c.muted }]}>{say}</Text> : null}
    </Bouncy>
  );
  const quick = (name: string, run: () => void, Icon?: typeof Page) => (
    <Bouncy key={name} accessibilityRole="button" onPress={run} style={[styles.quick, phone && styles.quickPhone, phone && plain && styles.quickHalf, { borderColor: c.edge, backgroundColor: c.card }]}>
      {plain && Icon ? <Icon size={20} color={c.ink} /> : null}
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
      <View style={[styles.ask, plain && styles.askRoomy]}>
        {plain && !minimal ? <Frame phone={phone} short={height < 800} /> : <Text accessibilityRole="header" style={[styles.question, phone && styles.questionPhone, plain && styles.questionLedger, { color: c.ink }]}>What would you like to do?</Text>}
        <View ref={actionsRef} style={plain ? [styles.rules, { borderColor: c.edge, backgroundColor: c.card }, restShadow(c)] : { gap: 10 }}>
          {plain ? <Grain strength={0.7} /> : null}
          {row('Tasks', due ? `${due} due this week` : '', <ListCheck size={22} color={mark} />, openTasks)}
          {row('Calendar', events ? `${events} ${events === 1 ? 'event' : 'events'} today` : '', <CalendarIcon size={22} color={mark} />, () => useUI.getState().openCalendar('month', now, null))}
          {row('Calc', '', <Calc size={22} color={mark} />, () => useUI.getState().setTab('calc'))}
          {row('Notes', notes.length > docs ? String(notes.length - docs) : '', <Page size={22} color={mark} />, () => useUI.getState().setTab('notes'))}
          {row('Docs', docs ? String(docs) : '', <Folder size={22} color={mark} />, () => useUI.getState().setTab('docs'))}
        </View>
        <View ref={quicksRef} style={styles.quicks}>
          {quick('Plan a trip', () => makeNote('itinerary'), Place)}
          {quick('Write a list', newList, ListCheck)}
          {quick('Split a bill', () => makeNote('split'), Bill)}
          {plain ? quick(phone ? 'Convert' : 'Convert $, units, %', () => { useRates.getState().setMode('money'); useUI.getState().setTab('calc'); }, Swap) : null}
        </View>
      </View>
    </ScrollView>
  );
  const pane = (title: string, side: 'left' | 'right', body: ReactNode) => {
    const inside = <><Title>{title}</Title>{body}</>;
    return side === 'left' ? <ShelfPanel ref={shelfRef} style={[styles.pane, plain && styles.paneLedger]}>{inside}</ShelfPanel>
      : <View ref={weekRef} style={[styles.pane, plain && styles.paneLedger, { borderColor: c.edge, backgroundColor: c.card }, restShadow(c)]}><Grain strength={0.7} />{inside}</View>;
  };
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

/** A panel's heading, in the panel's own colors. */
function Title({ children }: { children: string }) {
  const c = useTheme();
  return <Text style={[type.title, { color: c.ink, marginBottom: 12 }]} accessibilityRole="header">{children}</Text>;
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
  paneLedger: { width: 288, padding: 20 },
  middle: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 20 },
  ask: { width: '100%', maxWidth: 470 },
  question: { fontFamily: font.black, fontSize: 40, lineHeight: 44, letterSpacing: -1, marginBottom: 22, maxWidth: 340 },
  questionPhone: { fontSize: 33, lineHeight: 37, marginBottom: 18, maxWidth: 270 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 16, borderWidth: stroke, borderRadius: radius.lg },
  questionLedger: { fontFamily: font.bold },
  // Ledger: the picture, then the pages on one card
  askRoomy: { maxWidth: 760 },
  frame: { borderWidth: stroke, borderRadius: radius.lg, overflow: 'hidden', marginBottom: 14 },
  framed: { position: 'absolute', left: 28, bottom: 24, maxWidth: 380, fontFamily: font.bold, fontSize: 46, lineHeight: 49 },
  framedPhone: { left: 20, bottom: 18, maxWidth: 250, fontSize: 34, lineHeight: 37 },
  rules: { borderWidth: stroke, borderRadius: radius.lg, paddingHorizontal: 20 },
  ruled: { borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, paddingHorizontal: 2, minHeight: 57 },
  actionText: { flex: 1, fontFamily: font.bold, fontSize: 19, lineHeight: 25 },
  count: { textTransform: 'none' },
  quicks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  quick: { flexDirection: 'row', gap: 8, minHeight: 44, paddingHorizontal: 15, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  quickHalf: { flexBasis: '45%' },
  quickPhone: { flexGrow: 1, paddingHorizontal: 6 },
  quickText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  quickTextPhone: { fontSize: 14 },
  peeks: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10 },
  peek: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: stroke, borderRadius: radius.pill },
});
