import { memo } from 'react';
import { useWindowDimensions } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Circle } from 'react-native-svg';
import Animated, { Easing, FadeIn, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { palette } from '../theme/tokens';

/* The app's soft orbs ("balloons"): the landing's and screen saver's full set, and the shape the corner cluster uses. */

const ease = Easing.bezier(0.22, 1, 0.36, 1); // ease-out-quint: long, soft landings

type Orb = { x: number; y: number; r: number; color: string; o: number; home?: [number, number] };
// x/y are fractions of the screen; `home` marks the orbs that settle into the app's corner cluster
export const ORBS: Orb[] = [
  { x: 0.05, y: 0.04, r: 190, color: palette.pink, o: 0.95 },
  { x: 0.92, y: 0.12, r: 170, color: palette.violetBright, o: 0.9, home: [-30, -20] },
  { x: 0.78, y: 0.04, r: 140, color: palette.pink, o: 0.85, home: [-50, 30] },
  { x: 0.98, y: 0.3, r: 130, color: palette.coral, o: 0.7, home: [0, 60] },
  { x: 0.02, y: 0.5, r: 160, color: palette.coral, o: 0.6 },
  { x: 0.95, y: 0.68, r: 180, color: palette.pink, o: 0.55 },
  { x: 0.15, y: 0.9, r: 170, color: palette.violetBright, o: 0.6 },
  { x: 0.62, y: 1.0, r: 150, color: palette.coral, o: 0.5 },
];

/** Web: keeps a moving orb as a picture of its own. Without it Chrome paints the gradient again on every frame. */
export const moving = { willChange: 'transform' } as object;

/** A soft orb: a radial gradient that fades to transparent, so it reads as blurred on every platform. */
export const OrbShape = memo(function OrbShape({ r, color, id }: { r: number; color: string; id: string }) {
  return (
    <Svg width={r * 2} height={r * 2}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={1} />
          <Stop offset="0.45" stopColor={color} stopOpacity={0.7} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={r} cy={r} r={r} fill={`url(#${id})`} />
    </Svg>
  );
});

/** `wander` (0 to 1, looping) sends the orbs roaming around their places, for the screen saver. */
export function FloatingOrb({ orb, i, out, drift, px, py, reduce, wander }: { wander?: SharedValue<number>; orb: Orb; i: number; out: SharedValue<number>; drift: SharedValue<number>; px: SharedValue<number>; py: SharedValue<number>; reduce: boolean }) {
  const { width: W, height: H } = useWindowDimensions();
  const cx = orb.x * W;
  const cy = orb.y * H;
  // orbs grow with the screen (up to double) so big displays stay just as cloudy
  const r = orb.r * Math.max(1, Math.min(2, Math.max(W, H) / 900));
  const sign = i % 2 ? 1 : -1;
  const style = useAnimatedStyle(() => {
    const e = interpolate(out.value, [0.1, 1], [0, 1], 'clamp');
    // whole laps per loop, so the start and end of the loop meet
    const lap = wander ? (wander.value * (1 + (i % 3)) + i * 0.37) * Math.PI * 2 : 0;
    const dx = sign * 26 * (drift.value - 0.5) + (wander ? Math.sin(lap) * W * 0.12 * sign : 0);
    const dy = -sign * 20 * (drift.value - 0.5) + (wander ? Math.cos(lap) * H * 0.1 : 0);
    // each orb answers the cursor or finger on its own: a depth sway (nearer orbs move more), and a
    // gentle push away when the pointer comes close, so the clouds part around it
    const depth = 0.5 + (i % 3) * 0.35;
    const fx = (px.value + 1) * 0.5 * W - cx;
    const fy = (py.value + 1) * 0.5 * H - cy;
    const d = Math.max(1, Math.hypot(fx, fy));
    const push = Math.max(0, 1 - d / (r * 2.2)) * 46;
    const ix = (px.value * 12 * depth - (fx / d) * push) * (1 - out.value);
    const iy = (py.value * 9 * depth - (fy / d) * push) * (1 - out.value);
    if (reduce) return { opacity: orb.o * (1 - e), transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
    if (orb.home) {
      // drift into the app's corner cluster (centre about 70px in from the right, 60px down) and shrink
      const tx = W - 70 + orb.home[0] - cx;
      const ty = 60 + orb.home[1] - cy;
      return {
        opacity: orb.o * interpolate(e, [0, 0.7, 1], [1, 0.9, 0]),
        transform: [{ translateX: (dx + ix) * (1 - e) + tx * e }, { translateY: (dy + iy) * (1 - e) + ty * e }, { scale: interpolate(e, [0, 1], [1, 90 / r]) }],
      };
    }
    // everything else flies outward from the centre, swelling and sinking as it fades
    const vx = cx - W / 2;
    const vy = cy - H / 2;
    const len = Math.max(1, Math.hypot(vx, vy));
    const dist = Math.max(W, H) * 0.8;
    return {
      opacity: orb.o * (1 - e),
      transform: [{ translateX: dx + ix + (vx / len) * dist * e }, { translateY: dy + iy + (vy / len) * dist * e + 180 * e * e }, { scale: 1 + 0.5 * e }],
    };
  });
  return (
    <Animated.View entering={FadeIn.delay(i * 40).duration(700).easing(ease)} style={{ position: 'absolute', left: cx - r, top: cy - r }}>
      <Animated.View style={[moving, style]}>
        <OrbShape r={r} color={orb.color} id={`orb${i}`} />
      </Animated.View>
    </Animated.View>
  );
}
