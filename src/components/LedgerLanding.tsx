import { useEffect, useState, type ReactNode } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeInDown, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Bouncy } from './Bouncy';
import { AmpKey } from './AmpKey';
import { GoogleButton } from './AccountSheet';
import { HeroPanel } from './HeroPanel';
import { openInstall, useCanInstall } from './InstallApp';
import { Download, Mail } from './Icons';
import { linkProps } from './Links';
import { SignedInAs } from './SignedInAs';
import { useWaysIn } from './useWaysIn';
import { Wordmark, wordWidth } from './Wordmark';
import { useAuth } from '../store/auth';
import { SITE } from '../lib/legal';
import { ledgerLight, palette, type ThemeColors } from '../theme/tokens';

/* Ledger's landing: a task list, a calendar, a calculator, a pen and the tan ledger, gathered on one round black mat with a
   lime rim. It sits beside the words on wide screens and above them on phones, always whole. The picture is our own
   render, its edges fade to clear, and like the Playful landing it looks the same in light and dark. */

const PICTURE = require('../../assets/landing/ledger-cluster.webp') as number;
const PAGE = '#F9F9F7'; // the picture's own white (public/index.html paints it first)
const LIME = palette.lime;
const ease = Easing.bezier(0.22, 1, 0.36, 1);
const font = { text: 'IBMPlexSans_400Regular', strong: 'IBMPlexSans_500Medium' };
/** the landing is black on white; the brown and ivory start inside */
const c: ThemeColors = {
  ...ledgerLight, bg: '#F7F7F5', card: '#FFFFFF', cardAlt: '#F1F1EE', ink: '#1B1C1F', muted: '#5C5E66', edge: '#CFCFCA', inverseInk: '#F7F7F5',
  danger: '#B3261E', taupe: '#ECECE8', paper: '#FFFFFF', rule: '#E6E6E2', violet: '#1B1C1F', coral: '#1B1C1F', lime: '#1B1C1F', tab: '#1B1C1F', soft: '#E9E9E5',
  onSoft: '#1B1C1F', onLime: '#FFFFFF', onTab: '#FFFFFF', eq: ['#1B1C1F', '#1B1C1F'], gradient: ['#5C5E66', '#1B1C1F'],
};
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const ALT = 'Gathered on a round black desk mat: a weekly task list, a tan leather ledger with a gold ampersand, a calculator, a lime pen and a calendar';

function Cluster({ size, reduce }: { size: number; reduce: boolean }) {
  const seen = useSharedValue(0);
  const show = () => { seen.value = withTiming(1, { duration: reduce ? 200 : 1100, easing: ease }); };
  // it settles into place as it appears
  const settle = useAnimatedStyle(() => ({ opacity: seen.value, transform: reduce ? [] : [{ translateY: 18 * (1 - seen.value) }, { scale: 0.965 + 0.035 * seen.value }] }));
  return (
    <Animated.View style={[{ width: size, height: size }, settle]}>
      <Image source={PICTURE} onLoad={show} accessibilityLabel={ALT} accessibilityIgnoresInvertColors style={{ width: size, height: size }} />
    </Animated.View>
  );
}

/** One line of the name, sliding in from `from` points to the side. */
function Slide({ from, reduce, children }: { from: number; reduce: boolean; children: ReactNode }) {
  const [start] = useState(from); // turning the phone part way doesn't move it
  const t = useSharedValue(reduce ? 1 : 0);
  useEffect(() => { t.value = reduce ? 1 : withDelay(150, withTiming(1, { duration: 1200, easing: ease })); }, [t, reduce]);
  const move = useAnimatedStyle(() => ({ opacity: interpolate(t.value, [0, 0.35], [0, 1], 'clamp'), transform: [{ translateX: start * (1 - t.value) }] }));
  return <Animated.View style={move}>{children}</Animated.View>;
}

/** A way in. It turns lime under the pointer or a finger. */
function Way({ label, name, kind = 'line', icon, onPress }: { label: string; name?: string; kind?: 'main' | 'line' | 'text'; icon?: (ink: string) => ReactNode; onPress: () => void }) {
  const [over, setOver] = useState(false);
  const [down, setDown] = useState(false);
  const lit = over || down;
  const ink = kind === 'main' && !lit ? '#FFFFFF' : c.ink;
  return (
    <Bouncy still scaleTo={0.97} accessibilityRole="button" accessibilityLabel={name ?? label} onPress={onPress}
      onHoverIn={() => setOver(true)} onHoverOut={() => setOver(false)} onPressIn={() => setDown(true)} onPressOut={() => setTimeout(() => setDown(false), 160)}
      style={[styles.way, kind === 'main' && styles.main, kind === 'text' && styles.quiet, lit && styles.lit]}>
      {icon?.(ink)}
      <Text style={[styles.wayText, { color: ink }, kind === 'text' && !lit && styles.under]}>{label}</Text>
    </Bouncy>
  );
}

/** Google draws its own button and its color can't change, so this one gets a lime ring instead. */
function GoogleWay() {
  const [over, setOver] = useState(false);
  const hover = { onMouseEnter: () => setOver(true), onMouseLeave: () => setOver(false) };
  return <View {...hover} style={[styles.ring, over && { boxShadow: `0px 0px 0px 4px ${LIME}` }]}><GoogleButton dark square /></View>;
}

export function LedgerLanding() {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { out, reduce, authReady, signedIn, demo, welcome, google, enter, tryDemo } = useWaysIn(900);
  const canInstall = useCanInstall();
  const [text, setText] = useState(0); // how tall the words and buttons are, on phones

  const wide = W >= 700 && W / H >= 1.3;
  const cap = wide ? clamp(Math.min(W * 0.056, H * 0.1), 34, 92) : Math.min(W * 0.108, 54);
  const key = cap * 1.02;
  const side = wide ? clamp(W * 0.056, 32, 120) : 24;
  const column = Math.min(wide ? Math.max(Math.min(340, W * 0.36), key + cap * 0.2 + wordWidth('figure', cap)) : 400, W - side * 2);
  // on phones the picture sits under the two top buttons and takes what the words leave
  const head = insets.top + 52;
  const size = wide ? Math.min(W * 0.6, H * 1.06) : clamp(H - (text || 440) - head - insets.bottom, 160, Math.min(W, 620));

  const all = useAnimatedStyle(() => ({ opacity: interpolate(out.value, [0, 1], [1, 0], 'clamp') }));
  const corner = useAnimatedStyle(() => ({ opacity: interpolate(out.value, [0, 0.4], [1, 0], 'clamp') }));
  const rise = (n: number) => (reduce ? undefined : FadeInDown.delay(450 + n * 140).duration(900).easing(ease));

  const words = (
    <View onLayout={(e) => setText(Math.ceil(e.nativeEvent.layout.height))} style={wide ? { width: column } : { width: column + side * 2, alignSelf: 'center', paddingHorizontal: side, paddingTop: 6, paddingBottom: 20 }}>
      {welcome ? <Animated.View entering={rise(0)}><Text style={[styles.say, { marginBottom: 14 }]}>{welcome}</Text></Animated.View> : null}
      {/* the two lines of the name come in from opposite sides and meet */}
      <View accessible accessibilityRole="header" accessibilityLabel="Plan & Figure">
        <Slide from={-(side + wordWidth('plan', cap))} reduce={reduce}><Wordmark word="plan" cap={cap} color={c.ink} /></Slide>
        <Slide from={wide ? W * 0.5 : W - side} reduce={reduce}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: cap * 0.2, marginTop: cap * 0.34 }}>
            <AmpKey size={key} shadow={false} ink={c.ink} fill={LIME} edge={c.ink} />
            <Wordmark word="figure" cap={cap} color={c.ink} />
          </View>
        </Slide>
      </View>
      <Animated.View entering={rise(0)}>
        <Text style={[styles.say, { marginTop: wide ? cap * 0.44 : 20, maxWidth: wide ? 330 : 300, fontSize: wide ? clamp(W * 0.0162, 18, 24) : 18, lineHeight: wide ? clamp(W * 0.0224, 25, 33) : 25 }]}>
          Know what{'\u2019'}s due, what it costs and what comes next.
        </Text>
      </Animated.View>
      {!authReady ? null : signedIn ? (
        <Animated.View entering={rise(1)} style={[styles.ways, wide ? { maxWidth: 340, marginTop: 26 } : { marginTop: 18 }]}>
          <Way kind="main" label="Start planning" name="Enter Plan & Figure" onPress={() => enter('app')} />
          <Way label="Take the tour" name="Enter Plan & Figure with a guided tour" onPress={() => enter('tour')} />
          <SignedInAs style={[styles.fine, { lineHeight: 24, marginTop: 4 }]} linkStyle={styles.link} />
        </Animated.View>
      ) : (
        <Animated.View entering={rise(1)} style={[styles.ways, wide ? { maxWidth: 340, marginTop: 26 } : { marginTop: 18 }]}>
          {google ? <GoogleWay /> : null}
          <Way kind={google ? 'line' : 'main'} label="Sign in with your email" icon={(ink) => <Mail size={18} color={ink} />} onPress={() => useAuth.getState().openAccount()} />
          <Way kind="text" label={demo ? 'Keep going as a demo user' : 'Try it as a demo user'} onPress={tryDemo} />
          <Text style={styles.fine}>
            The demo stays on this device until you make an account. By continuing you agree to the{' '}
            <Text {...linkProps(`${SITE}/terms`)} style={styles.link}>Terms</Text>
            {' '}and{' '}
            <Text {...linkProps(`${SITE}/privacy`)} style={styles.link}>Privacy Policy</Text>.
          </Text>
        </Animated.View>
      )}
    </View>
  );

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: PAGE }, all]} accessibilityViewIsModal aria-modal>
      {wide ? <View style={{ position: 'absolute', left: W * 0.695 - size / 2, top: (H - size) / 2 }}><Cluster size={size} reduce={reduce} /></View> : null}
      <ScrollView style={StyleSheet.absoluteFill} showsVerticalScrollIndicator={false} contentContainerStyle={wide ? { flexGrow: 1, justifyContent: 'center', paddingLeft: side, paddingTop: 76, paddingBottom: 32 } : { flexGrow: 1, justifyContent: 'center', paddingTop: head, paddingBottom: insets.bottom }}>
        {wide ? null : <View style={{ alignItems: 'center' }}><Cluster size={size} reduce={reduce} /></View>}
        {words}
      </ScrollView>

      {/* passed as a prop, on a plain View, so clicks reach the buttons underneath (see Landing) */}
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        {canInstall ? (
          <Animated.View style={[{ position: 'absolute', left: wide ? side : 16, top: insets.top + 16 }, corner]}>
            <Bouncy still accessibilityRole="button" accessibilityLabel="Download the app" onPress={openInstall} style={styles.get}>
              <Download size={18} color={c.ink} />
              <Text style={[styles.wayText, { fontSize: 15 }]}>{W < 370 ? 'Download' : 'Download the app'}</Text>
            </Bouncy>
          </Animated.View>
        ) : null}
        <HeroPanel ink={c.ink} top={insets.top} fade={corner} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  say: { fontFamily: font.text, fontSize: 16, lineHeight: 23, color: c.ink, maxWidth: 380 },
  ways: { width: '100%', maxWidth: 440, gap: 10 },
  way: { flexDirection: 'row', gap: 10, height: 48, paddingHorizontal: 16, borderRadius: 6, borderWidth: 1, borderColor: c.ink, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  main: { backgroundColor: c.ink },
  quiet: { height: 44, borderColor: 'transparent', backgroundColor: 'transparent' },
  lit: { backgroundColor: LIME, borderColor: c.ink },
  under: { textDecorationLine: 'underline' },
  ring: { borderRadius: 4 },
  wayText: { fontFamily: font.strong, fontSize: 16, color: c.ink },
  fine: { fontFamily: font.text, fontSize: 13, lineHeight: 19, color: '#33343A', marginTop: 2 },
  link: { fontFamily: font.strong, textDecorationLine: 'underline' },
  get: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingLeft: 12, paddingRight: 16, borderRadius: 6, borderWidth: 1, borderColor: c.edge, backgroundColor: '#FFFFFF' },
});
