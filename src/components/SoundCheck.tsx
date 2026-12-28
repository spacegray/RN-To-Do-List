import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { level, soundCheck } from '../lib/sounds';
import { useSoundCheck } from '../store/soundCheck';
import { useUI } from '../store/ui';
import { font } from '../theme/tokens';
import { themed } from '../theme/styles';

const BARS = [0.55, 0.85, 1, 0.75, 0.5];

function Bar({ loud, tall, color }: { loud: SharedValue<number>; tall: number; color: string }) {
  const h = useAnimatedStyle(() => ({ height: 3 + loud.value * tall * 15 }));
  return <Animated.View style={[styles.bar, { backgroundColor: color }, h]} />;
}

/** A switch that plays the reminder alert until it's turned off, with a meter showing what the app is really sending out. */
export function SoundCheck({ ink, muted, on: fill }: { ink: string; muted: string; on: string }) {
  const { on, say } = useSoundCheck();
  const alert = useUI((s) => s.alertSound);
  const loud = useSharedValue(0);
  useEffect(() => {
    if (!on) { loud.set(withTiming(0, { duration: 200 })); return; }
    const t = setInterval(() => loud.set(withTiming(Math.min(1, level() * 1.5), { duration: 70 })), 70);
    return () => clearInterval(t);
  }, [on, loud]);
  // leaving the place it was started from stops it
  useEffect(() => () => { if (useSoundCheck.getState().on) soundCheck(false); }, []);

  const words = !on ? null
    : say === 'mic' ? 'Voice typing is on, so sounds are paused. Stop it to run the check.'
    : say === 'blocked' ? 'Your browser is blocking sound. Tap anywhere on the page, and check that this tab or site isn’t muted.'
    : say === 'starting' ? 'Starting…'
    : `Playing ${alert === 'off' ? 'Chime. Your alerts are set to Off, so reminders stay silent' : 'your alert'}. Can’t hear it? Turn up the volume, check that this tab isn’t muted, and on an iPhone turn off silent mode.`;
  return (
    <View>
      <Pressable accessibilityRole="switch" aria-checked={on} accessibilityLabel="Sound check" onPress={() => soundCheck(!on)} style={styles.row}>
        <Text style={[styles.name, { color: ink }]}>Sound check</Text>
        <View style={styles.meter} aria-hidden>{BARS.map((b, i) => <Bar key={i} loud={loud} tall={b} color={ink} />)}</View>
        <View style={[styles.track, { borderColor: ink, backgroundColor: on ? fill : 'transparent' }]}>
          <View style={[styles.knob, { backgroundColor: ink, marginLeft: on ? 18 : 0 }]} />
        </View>
      </Pressable>
      {words ? <Text accessibilityLiveRegion="polite" style={[styles.words, { color: muted }]}>{words}</Text> : null}
    </View>
  );
}

const styles = themed({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  name: { flex: 1, fontFamily: font.bold, fontSize: 14 },
  meter: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 18 },
  bar: { width: 3, borderRadius: 2 },
  track: { width: 42, height: 24, borderRadius: 12, borderWidth: 2, padding: 2, justifyContent: 'center' },
  knob: { width: 16, height: 16, borderRadius: 8 },
  words: { fontFamily: font.medium, fontSize: 12, lineHeight: 17, marginBottom: 6 },
});
