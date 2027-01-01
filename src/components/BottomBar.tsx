import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { TabBar } from './TabBar';
import { FooterToggle } from './Footer';
import { motion } from '../theme/tokens';
import { themed } from '../theme/styles';
import { Charcoal } from '../theme/useTheme';
import { useUI } from '../store/ui';
import { swiping } from '../lib/swipeGuard';

/** Height of the row with the tabs showing, and swiped away to just the arrow. */
export const BAR_H = 78;
export const BAR_H_CLOSED = 42;

const settle = (close: boolean) => useUI.getState().setBarHidden(close);

/**
 * The tab bar and its arrow. Swiping down puts the tabs away and leaves the arrow, which brings them back (so does
 * swiping up). With the tabs showing, the arrow opens the credits.
 */
export function BottomBar({ wide }: { wide: boolean }) {
  const hidden = useUI((s) => s.barHidden);
  const p = useSharedValue(hidden ? 1 : 0); // 0 showing, 1 put away
  const from = useSharedValue(0);
  const y0 = useSharedValue(0); // where the finger landed: a quick flick can be over before the swipe counts as started
  useEffect(() => { p.set(withSpring(hidden ? 1 : 0, motion.spring)); }, [hidden, p]);

  const pan = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-24, 24])
    .onBegin((e) => { y0.set(e.absoluteY); })
    .onStart(() => { from.set(p.get()); scheduleOnRN(swiping, true); })
    .onUpdate((e) => { p.set(Math.max(0, Math.min(1, from.get() + (e.absoluteY - y0.get()) / 60))); })
    .onEnd((e) => {
      const dy = e.absoluteY - y0.get();
      const close = Math.abs(dy) > 24 ? dy > 0 : from.get() > 0.5;
      p.set(withSpring(close ? 1 : 0, motion.spring));
      scheduleOnRN(settle, close);
    })
    .onFinalize(() => { scheduleOnRN(swiping, false); });

  const row = useAnimatedStyle(() => ({ height: interpolate(p.value, [0, 1], [BAR_H, BAR_H_CLOSED], 'clamp') }));
  const tabs = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.8], [1, 0], 'clamp'),
    transform: [{ translateY: interpolate(p.value, [0, 1], [0, 64], 'clamp') }],
  }));
  return (
    <GestureDetector gesture={pan} touchAction="none">
      <Animated.View
        style={[styles.row, wide && styles.wide, row]}
      >
        <Animated.View style={[styles.tabs, tabs, hidden && { pointerEvents: 'none' }]} aria-hidden={hidden}
          importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={hidden}
          {...(Platform.OS === 'web' ? ({ inert: hidden || undefined } as object) : {})}>
          <Charcoal.Provider value><TabBar /></Charcoal.Provider>
        </Animated.View>
        <View><FooterToggle small={hidden} /></View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = themed({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 20, paddingTop: 4, overflow: 'hidden' },
  wide: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  tabs: { flex: 1 },
});
