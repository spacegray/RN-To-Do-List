import { memo, useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { OrbShape, moving } from './Orbs';
import { PHONE, palette } from '../theme/tokens';
import { Drafting } from './Drafting';
import { Grain } from './Grain';
import { useTheme } from '../theme/useTheme';
import { useLook } from '../theme/look';
import { HERO_DEFAULT, useUI } from '../store/ui';

const CELL = 28;

type Balloon = { /** centre, from the window's top right corner */ x: number; y: number; r: number; o: number; float: [number, number] };
const BALLOONS: Balloon[] = [
  { x: 160, y: 40, r: 125, o: 0.8, float: [26, -18] },
  { x: 70, y: 25, r: 115, o: 0.9, float: [-30, 24] },
  { x: 45, y: 125, r: 105, o: 0.7, float: [14, 30] },
  { x: 135, y: 130, r: 90, o: 0.75, float: [-20, -22] },
];
/** how far a balloon notices the mouse (times its radius), and the most it moves away */
const REACH = 2;
const PUSH = 75;
/** smaller on phones, so they stay in their corner */
const PHONE_BALLOONS = BALLOONS.map((b) => ({ ...b, x: b.x * 0.75, y: b.y * 0.75, r: b.r * 0.75 }));
const soft = { stiffness: 38, damping: 11, mass: 1 };

/** One balloon: floats on its own, slides out of the mouse's way, then comes back. */
function CornerBalloon({ b, i, color, dim, t, W, reduce }: { b: Balloon; i: number; color: string; dim: number; t: SharedValue<number>; W: number; reduce: boolean }) {
  const ox = useSharedValue(0);
  const oy = useSharedValue(0);
  const cx = W - b.x;

  useEffect(() => {
    // the backdrop is behind everything and takes no touches, so it listens to the window
    if (process.env.EXPO_OS !== 'web' || reduce) return;
    let tx = 0;
    let ty = 0;
    const go = (x: number, y: number) => {
      if (Math.abs(x - tx) + Math.abs(y - ty) < 1) return; // far away, or hardly moved
      tx = x; ty = y;
      ox.value = withSpring(x, soft);
      oy.value = withSpring(y, soft);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const dx = cx - e.clientX;
      const dy = b.y - e.clientY;
      const d = Math.max(1, Math.hypot(dx, dy));
      const p = Math.max(0, 1 - d / (b.r * REACH)) * PUSH;
      go((dx / d) * p, (dy / d) * p);
    };
    const gone = () => go(0, 0);
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', gone);
    return () => {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', gone);
    };
  }, [b, cx, ox, oy, reduce]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: b.float[0] * t.value + ox.value }, { translateY: b.float[1] * t.value + oy.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: cx - b.r, top: b.y - b.r, opacity: b.o * dim }, moving, style]}>
      <OrbShape r={b.r} color={color} id={`balloon${i}`} />
    </Animated.View>
  );
}

/** Graph paper grid plus a cluster of soft balloons in the top corner, where the landing's orbs drift to. */
export const Backdrop = memo(function Backdrop() {
  const c = useTheme();
  const ledger = useLook((s) => s.look === 'ledger'); // a desk with a fine grain
  const minimal = useUI((s) => s.minimal);
  const drafting = useUI((s) => !s.home && s.tab !== 'tasks');
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  // in light mode the balloons take the colors picked in the color panel (the almost-white first stop is skipped);
  // until some are picked, and in dark mode, they are the brand's violet, pink, coral and lime
  const fill = useUI((s) => s.heroFill);
  const picked = fill.join() !== HERO_DEFAULT.join();
  const tints = c.mode === 'dark' || !picked ? [palette.violet, palette.pink, palette.coral, palette.lime] : [...(fill.length > 2 ? fill.slice(1) : fill)].reverse();
  const t = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    t.value = withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduce, t]);

  if (minimal) return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]} />;
  if (ledger) return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}><Grain /><Drafting on={drafting} /></View>;
  const cols = Math.ceil(width / CELL);
  const rows = Math.ceil(height / CELL);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, overflow: "hidden" }]}>
      {Array.from({ length: cols }, (_, i) => (
        <View key={`v${i}`} style={{ position: 'absolute', left: i * CELL, top: 0, bottom: 0, width: 1, backgroundColor: c.grid }} />
      ))}
      {Array.from({ length: rows }, (_, i) => (
        <View key={`h${i}`} style={{ position: 'absolute', top: i * CELL, left: 0, right: 0, height: 1, backgroundColor: c.grid }} />
      ))}
      {(width < PHONE ? PHONE_BALLOONS : BALLOONS).map((b, i) => <CornerBalloon key={i} b={b} i={i} color={tints[i % tints.length]} dim={c.mode === 'dark' ? 0.75 : 1} t={t} W={width} reduce={reduce} />)}
    </View>
  );
});
