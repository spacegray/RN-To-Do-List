import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View, useWindowDimensions, type HostInstance } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, FadeIn, FadeOut, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Bouncy } from './Bouncy';
import { FloatingOrb, ORBS } from './Orbs';
import { LogoCluster } from './LogoCluster';
import { heroPoints } from './HeroPanel';
import { faces as font, palette } from '../theme/tokens';
import { useUI } from '../store/ui';
import { useEscape } from '../lib/useEscape';

const LAP = 60_000; // slow enough to be calm
const ease = Easing.bezier(0.22, 1, 0.36, 1);

/** The landing's background, roaming, with only a way back in. It hides the screen; it doesn't lock it. */
export function ScreenSaver() {
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const fill = useUI((s) => s.heroFill);
  const dir = useUI((s) => s.heroDir);
  const close = () => useUI.getState().setSaver(false);
  useEscape(close);

  const still = useSharedValue(0);
  const drift = useSharedValue(0.5);
  const wander = useSharedValue(0);
  const px = useSharedValue(0);
  const py = useSharedValue(0);
  useEffect(() => {
    if (!reduce) wander.value = withRepeat(withTiming(1, { duration: LAP, easing: Easing.linear }), -1, false);
  }, [reduce, wander]);

  // web: Enter or Space goes back in, and then the keyboard carries on from where it was
  const enter = useRef<HostInstance>(null);
  useEffect(() => {
    if (process.env.EXPO_OS !== 'web') return;
    const before = document.activeElement as HTMLElement | null;
    // the fade-in hides everything for a moment, and something hidden can't take focus
    const grab = setInterval(() => {
      enter.current?.focus();
      if (document.activeElement === (enter.current as unknown as Element | null)) clearInterval(grab);
    }, 40);
    return () => { clearInterval(grab); setTimeout(() => { if (before?.isConnected) before.focus(); }, 0); };
  }, []);

  const follow = process.env.EXPO_OS === 'web' && !reduce ? {
    onPointerMove: (e: { nativeEvent: { clientX?: number; clientY?: number } }) => {
      px.value = withTiming(((e.nativeEvent.clientX ?? W / 2) / W) * 2 - 1, { duration: 865, easing: ease });
      py.value = withTiming(((e.nativeEvent.clientY ?? H / 2) / H) * 2 - 1, { duration: 865, easing: ease });
    },
  } : {};

  return (
    <Animated.View entering={FadeIn.duration(500)} exiting={FadeOut.duration(450)} style={styles.cover} accessibilityViewIsModal aria-modal role="dialog" aria-label="Screen saver" {...follow}>
      <LinearGradient colors={fill as unknown as readonly [string, string, ...string[]]} {...heroPoints(dir)} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
        {ORBS.map((o, i) => <FloatingOrb key={i} orb={o} i={i} out={still} drift={drift} px={px} py={py} reduce={reduce} wander={wander} />)}
      </View>
      <Bouncy ref={enter} accessibilityRole="button" accessibilityLabel="Enter: back to the app" onPress={close} style={styles.enter}>
        <LogoCluster size={38} />
        <Text style={styles.arrow}>→</Text>
      </Bouncy>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, zIndex: 100, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  enter: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 24, borderRadius: 32, borderWidth: 2, borderColor: palette.ink, backgroundColor: palette.lime, justifyContent: 'center', boxShadow: `4px 4px 0px ${palette.ink}` },
  arrow: { fontFamily: font.black, fontSize: 26, lineHeight: 32, color: palette.ink },
});
