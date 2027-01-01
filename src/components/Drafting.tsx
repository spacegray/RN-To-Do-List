import { useEffect } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Grain } from './Grain';
import { PHONE } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/** An architect's sheet: eight pixels to a small square, five of those to a large one. */
const SMALL = 8;
const LARGE = 40;

const lines = (color: string) => `linear-gradient(to right, ${color} 1px, transparent 1px), linear-gradient(to bottom, ${color} 1px, transparent 1px)`;

/** Ledger's Calc, Notes and Docs lie on drafting paper. It fades over the desk as the page changes. */
export function Drafting({ on }: { on: boolean }) {
  const c = useTheme();
  const { width, height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const shown = useSharedValue(on ? 1 : 0);
  useEffect(() => { shown.set(reduce ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: 260 })); }, [on, reduce, shown]);
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));
  if (Platform.OS !== 'web') return null;
  const dark = c.mode === 'dark';
  const ink = dark ? '222,205,178' : '92,80,62';
  const [faint, firm, frame] = (dark ? [0.045, 0.1, 0.26] : width < PHONE ? [0.055, 0.11, 0] : [0.07, 0.14, 0.38]).map((a) => `rgba(${ink},${a})`);
  // a large line runs down the middle of the window, so both edges of the page's column fall on one too
  const left = Math.round(width / 2) % LARGE;
  const top = 8; // the border clears the header's buttons
  const sheet = (size: number, color: string) => <View style={[StyleSheet.absoluteFill, { backgroundImage: lines(color), backgroundSize: `${size}px ${size}px`, backgroundPosition: `${left}px ${top}px` } as object]} />;
  // the drawing's border, on the grid, with a mark halfway along each side; phones have no room for it
  const edge = left < 16 ? left + LARGE : left;
  const wide = width - 2 * edge + 1;
  const tall = Math.floor((height - 2 * top) / SMALL) * SMALL + 1;
  const mark = (at: object) => <View style={[{ position: 'absolute', backgroundColor: frame }, at]} />;
  return (
    <Animated.View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: dark ? '#1B1A18' : '#ECEAE4' }, fade]}>
      {sheet(SMALL, faint)}
      {sheet(LARGE, firm)}
      {width < PHONE ? null : (
        <View style={{ position: 'absolute', left: edge, top, width: wide, height: tall, borderWidth: 1, borderColor: frame }}>
          {mark({ left: Math.round(wide / 2) - 1, top: -7, width: 1, height: 14 })}
          {mark({ left: Math.round(wide / 2) - 1, bottom: -7, width: 1, height: 14 })}
          {mark({ top: Math.round(tall / 2) - 1, left: -7, height: 1, width: 14 })}
          {mark({ top: Math.round(tall / 2) - 1, right: -7, height: 1, width: 14 })}
        </View>
      )}
      <Grain strength={0.8} />
    </Animated.View>
  );
}
