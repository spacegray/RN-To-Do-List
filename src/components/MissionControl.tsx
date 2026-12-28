import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Bouncy } from './Bouncy';
import { useTourTarget } from './tour';
import { Bell, CalendarIcon, Close, Moon, Note, Palette, Saver } from './Icons';
import { SoundCheck } from './SoundCheck';
import { dock, glance, landing } from '../lib/glance';
import { formatDue } from '../lib/parseTask';
import { hasSounds, play, ring } from '../lib/sounds';
import { swiping } from '../lib/swipeGuard';
import { useNow } from '../lib/useNow';
import type { AlertSound } from '../lib/soundNotes';
import { useLists } from '../store/lists';
import { useTasks } from '../store/tasks';
import { useUI } from '../store/ui';
import { isLedger } from '../theme/look';
import { themed } from '../theme/styles';
import { font, type } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/*
 * Mission Control: a sheet of glass stuck to one side of the screen. Shut, it's a slim tab that fits in the page's margin;
 * open, it has what's next and the switches people reach for most. Drag it up, down or across: it sticks to the nearer
 * side and stays there on the next visit.
 */

const TAB = { w: 26, h: 78 };
const WIDE = 268;
const USUAL = 339;
const web = Platform.OS === 'web';
const spring = { damping: 19, stiffness: 190, mass: 0.8 };

/** Frosted glass: blurred page behind a thin tint, with light caught along the top and left edges. */
function glass(dark: boolean, solid: boolean) {
  const tint = dark ? '26,24,36' : '255,255,255';
  if (!web || solid) return { backgroundColor: `rgba(${tint},0.96)`, borderColor: dark ? 'rgba(255,255,255,0.3)' : 'rgba(17,17,17,0.3)' };
  return {
    backgroundColor: `rgba(${tint},${dark ? 0.62 : 0.56})`,
    backdropFilter: 'blur(16px) saturate(190%)',
    borderColor: dark ? 'rgba(255,255,255,0.28)' : 'rgba(17,17,17,0.22)',
    boxShadow: dark
      ? 'inset 1px 1px 1px rgba(255,255,255,0.45), inset -1px -1px 1px rgba(255,255,255,0.14), 0px 14px 36px rgba(0,0,0,0.5)'
      : 'inset 2px 2px 2px rgba(255,255,255,0.95), inset -1px -1px 2px rgba(255,255,255,0.7), 0px 14px 36px rgba(17,17,17,0.2)',
  };
}
const lessGlass = () => web && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches;

/** The picked colors drifting inside the glass, and a patch of light that follows the mouse. */
function Shine({ px, py, lit, calm }: { px: ReturnType<typeof useSharedValue<number>>; py: ReturnType<typeof useSharedValue<number>>; lit: ReturnType<typeof useSharedValue<number>>; calm: boolean }) {
  const c = useTheme();
  const t = useSharedValue(0);
  useEffect(() => { if (!calm) t.set(withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }), -1, true)); }, [calm, t]);
  const drift = useAnimatedStyle(() => ({ transform: [{ translateX: -70 + t.value * 90 }, { translateY: t.value * 60 - 40 }, { rotate: `${t.value * 50}deg` }] }));
  const spot = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ translateX: px.value - 110 }, { translateY: py.value - 110 }] }));
  if (!web || isLedger()) return null;
  const g = c.gradient;
  const colors = { backgroundImage: `radial-gradient(circle at 28% 30%, ${g[0]}55, transparent 42%), radial-gradient(circle at 74% 62%, ${g[g.length - 1]}4D, transparent 44%), radial-gradient(circle at 40% 88%, ${c.lime}59, transparent 40%)` };
  const light = { backgroundImage: `radial-gradient(circle, rgba(255,255,255,${c.mode === 'dark' ? 0.2 : 0.85}), transparent 66%)` };
  return (
    <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Animated.View style={[styles.drift, colors as object, drift]} />
      <Animated.View style={[styles.spot, light as object, spot]} />
    </View>
  );
}

let lastAlert: AlertSound = 'chime'; // what the Alerts switch goes back to
function flipAlerts() {
  const { alertSound } = useUI.getState();
  if (alertSound !== 'off') { lastAlert = alertSound; useUI.setState({ alertSound: 'off' }); return; }
  useUI.setState({ alertSound: lastAlert });
  ring(lastAlert);
}
const leaveFor = (run: () => void) => () => { useUI.setState({ missionOpen: false }); run(); };
const toCalendar = leaveFor(() => useUI.getState().openCalendar('month', Date.now(), null));
const toThemes = leaveFor(() => useUI.getState().setHeroPanel(true));
const toSaver = leaveFor(() => useUI.getState().setSaver(true));

export function MissionControl({ top, bottom }: { top: number; bottom: number }) {
  const c = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const shown = useUI((s) => s.mission);
  const open = useUI((s) => s.missionOpen);
  const side = useUI((s) => s.missionSide);
  const at = useUI((s) => s.missionAt);
  const calm = useReducedMotion();
  const target = useTourTarget('mission');
  const [tall, setTall] = useState(USUAL);
  const dark = c.mode === 'dark';

  // placed by its usual height, so a line of text appearing inside doesn't move the switch under someone's finger
  const box = open ? { w: Math.min(WIDE, W - 24), h: Math.min(tall, USUAL) } : TAB;
  const screen = { w: W, top, bottom: H - bottom };
  const gap = open ? 10 : 0;
  const rest = dock(side, at, box, screen, gap);
  if (open) rest.y = Math.max(top, Math.min(rest.y, screen.bottom - tall));
  const x = useSharedValue(rest.x);
  const y = useSharedValue(rest.y);
  const x0 = useSharedValue(0);
  const y0 = useSharedValue(0);
  const held = useSharedValue(0);
  const lean = useSharedValue(0);
  const px = useSharedValue(110);
  const py = useSharedValue(20);
  const lit = useSharedValue(0);
  useEffect(() => {
    x.set(calm ? rest.x : withSpring(rest.x, spring));
    y.set(calm ? rest.y : withSpring(rest.y, spring));
  }, [rest.x, rest.y, calm, x, y]);
  const set = (missionOpen: boolean) => useUI.setState({ missionOpen });

  const letGo = (cx: number, cy: number, vx: number) => {
    const to = landing(cx, cy, vx, box, screen);
    const spot = dock(to.side, to.at, box, screen, gap);
    // same place as before: nothing re-renders, so settle it from here
    x.set(calm ? spot.x : withSpring(spot.x, spring));
    y.set(calm ? spot.y : withSpring(spot.y, spring));
    useUI.setState({ missionSide: to.side, missionAt: to.at });
  };
  const pan = Gesture.Pan().minDistance(5)
    .onStart(() => { x0.set(x.get()); y0.set(y.get()); held.set(withTiming(1, { duration: 140 })); scheduleOnRN(swiping, true); })
    .onUpdate((e) => { x.set(x0.get() + e.translationX); y.set(y0.get() + e.translationY); lean.set(calm ? 0 : Math.max(-7, Math.min(7, e.velocityX / 130))); })
    .onEnd((e) => { scheduleOnRN(letGo, x.get(), y.get(), e.velocityX); })
    .onFinalize(() => { held.set(withTiming(0, { duration: 200 })); lean.set(withSpring(0, spring)); scheduleOnRN(swiping, false); });
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${lean.value}deg` }, { scale: 1 + held.value * 0.04 }] }));

  // arrow keys move it too
  const keys = web ? {
    onKeyDown: (e: { key?: string; nativeEvent?: { key: string }; preventDefault: () => void }) => {
      const k = e.nativeEvent?.key ?? e.key;
      const to = k === 'ArrowLeft' ? { missionSide: 'left' as const } : k === 'ArrowRight' ? { missionSide: 'right' as const }
        : k === 'ArrowUp' ? { missionAt: Math.max(0, at - 0.1) } : k === 'ArrowDown' ? { missionAt: Math.min(1, at + 0.1) } : null;
      if (to) { e.preventDefault(); useUI.setState(to); }
    },
  } : {};
  // it isn't a dialog: the page underneath keeps its keyboard, so Escape only counts from inside
  const esc = web && open ? { onKeyDown: (e: { nativeEvent: { key: string }; stopPropagation: () => void }) => { if (e.nativeEvent.key === 'Escape') { e.stopPropagation(); set(false); } } } : {};
  const follow = web && !calm ? {
    onPointerMove: (e: { currentTarget: unknown; nativeEvent: { clientX?: number; clientY?: number } }) => {
      const r = (e.currentTarget as unknown as HTMLElement).getBoundingClientRect?.();
      if (!r) return;
      px.set((e.nativeEvent.clientX ?? 0) - r.left);
      py.set((e.nativeEvent.clientY ?? 0) - r.top);
    },
    onPointerEnter: () => lit.set(withTiming(1, { duration: 200 })),
    onPointerLeave: () => lit.set(withTiming(0, { duration: 400 })),
  } : {};

  if (!shown) return null;
  const look = glass(dark, lessGlass());
  return (
    <View pointerEvents="box-none" style={styles.layer}>
      <Animated.View {...(follow as object)} {...(esc as object)}
        style={[styles.sheet, look as object, open ? { width: box.w } : [TAB_BOX, side === 'left' ? styles.onLeft : styles.onRight], place]}>
        <Shine px={px} py={py} lit={lit} calm={calm} />
        {open ? (
          <Animated.View key="open" entering={FadeIn.duration(220)} onLayout={(e) => setTall(Math.ceil(e.nativeEvent.layout.height) + 2)}>
            <GestureDetector gesture={pan} touchAction="none">
              <View collapsable={false} style={[styles.head, web && ({ cursor: 'grab' } as object)]}>
                <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>Mission Control</Text>
                <Bouncy {...(keys as object)} accessibilityRole="button" accessibilityLabel="Close Mission Control" onPress={() => set(false)} style={styles.close}>
                  <Close size={16} color={c.ink} />
                </Bouncy>
              </View>
            </GestureDetector>
            <Inside maxHeight={screen.bottom - screen.top - 60} />
          </Animated.View>
        ) : (
          <GestureDetector gesture={pan} touchAction="none">
            <View collapsable={false} style={{ flex: 1 }}>
              <Bouncy ref={target} {...(keys as object)} still accessibilityRole="button" accessibilityLabel="Open Mission Control. Drag it, or use the arrow keys, to move it" aria-expanded={false}
                onPress={() => set(true)} style={styles.tab}>
                <LateDot />
                <View style={[styles.pull, { backgroundColor: c.ink }]} />
              </Bouncy>
            </View>
          </GestureDetector>
        )}
      </Animated.View>
    </View>
  );
}

function useGlance() {
  const now = useNow();
  const tasks = useTasks((s) => s.tasks);
  const lists = useLists((s) => s.lists);
  return useMemo(() => glance(tasks, new Set(lists.filter((l) => l.archivedAt == null).map((l) => l.id)), now), [tasks, lists, now]);
}

/** On the shut tab: something is late. */
function LateDot() {
  const c = useTheme();
  return useGlance().late ? <View style={[styles.late, { backgroundColor: c.danger }]} /> : null;
}

function Inside({ maxHeight }: { maxHeight: number }) {
  const c = useTheme();
  const { late, left, done, next } = useGlance();
  const effects = useUI((s) => s.effects);
  const alert = useUI((s) => s.alertSound);
  const dark = c.mode === 'dark';
  const openNext = () => {
    if (!next) return;
    useLists.getState().select(next.listId);
    useUI.getState().setTab('tasks');
    useUI.setState({ focusTask: next.id, missionOpen: false });
  };
  const tile = (name: string, icon: ReactNode, onPress: () => void, on?: boolean) => (
    <Bouncy key={name} accessibilityRole={on === undefined ? 'button' : 'switch'} aria-checked={on} accessibilityLabel={name === 'Hide' ? 'Hide the screen' : name} onPress={onPress}
      style={[styles.tile, { backgroundColor: on ? c.tab : dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.66)' }]}>
      {icon}
      <Text style={[styles.tileText, { color: on ? c.onTab : c.ink }]}>{name}</Text>
    </Bouncy>
  );
  const tint = (on?: boolean) => (on ? c.onTab : c.ink);
  const sum = [late ? `${late} late` : '', `${left} left today`, done ? `${done} done` : ''].filter(Boolean).join(' · ');
  return (
    <View style={[styles.body, web && ({ maxHeight, overflowY: 'auto' } as object)]}>
      <Bouncy accessibilityRole="button" accessibilityLabel={next ? `Next: ${next.title}, ${formatDue(next.due)}. Open it` : 'Nothing coming up'} disabled={!next} onPress={openNext}
        style={[styles.next, { backgroundColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.66)' }]}>
        <Text style={[type.label, { color: c.ink }]}>{sum}</Text>
        <Text numberOfLines={2} style={[styles.nextText, { color: c.ink }]}>{next ? next.title : 'Nothing coming up'}</Text>
        {next ? <Text style={[styles.when, { color: c.ink }]}>{formatDue(next.due)}</Text> : null}
      </Bouncy>
      <View style={styles.tiles}>
        {hasSounds ? tile('Effects', <Note size={20} color={tint(effects)} />, () => { useUI.setState({ effects: !effects }); if (!effects) play('done'); }, effects) : null}
        {hasSounds ? tile('Alerts', <Bell size={20} color={tint(alert !== 'off')} />, flipAlerts, alert !== 'off') : null}
        {tile('Dark', <Moon size={20} color={tint(dark)} />, () => useUI.getState().setTheme(dark ? 'light' : 'dark'), dark)}
        {tile('Calendar', <CalendarIcon size={20} color={c.ink} />, toCalendar)}
        {tile('Themes', <Palette size={20} color={c.ink} />, toThemes)}
        {tile('Hide', <Saver size={20} color={c.ink} />, toSaver)}
      </View>
      {hasSounds ? <SoundCheck ink={c.ink} muted={c.ink} on={isLedger() ? c.soft : c.lime} /> : null}
    </View>
  );
}

const TAB_BOX = { width: TAB.w, height: TAB.h };
const styles = themed({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  sheet: { position: 'absolute', top: 0, left: 0, borderWidth: 1, borderRadius: 24, overflow: 'hidden' },
  onLeft: { borderRadius: 0, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderLeftWidth: 0 },
  onRight: { borderRadius: 0, borderTopLeftRadius: 16, borderBottomLeftRadius: 16, borderRightWidth: 0 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  pull: { width: 4, height: 34, borderRadius: 2, opacity: 0.75 },
  late: { width: 9, height: 9, borderRadius: 5 },
  drift: { position: 'absolute', left: -190, top: -170, width: 680, height: 680 },
  spot: { position: 'absolute', left: 0, top: 0, width: 220, height: 220 },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 8, paddingTop: 8 },
  title: { flex: 1, fontFamily: font.black, fontSize: 18, letterSpacing: -0.4 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 10, gap: 8 },
  next: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11, gap: 3 },
  nextText: { fontFamily: font.bold, fontSize: 16, lineHeight: 21 },
  when: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexGrow: 1, flexBasis: '30%', minHeight: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 5 },
  tileText: { fontFamily: font.bold, fontSize: 12, lineHeight: 16 },
});
