import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeInDown, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Bouncy } from './Bouncy';
import { AmpKey } from './AmpKey';
import { GoogleButton } from './AccountSheet';
import { HeroPanel } from './HeroPanel';
import { openInstall, useCanInstall } from './InstallApp';
import { Download, Mail } from './Icons';
import { linkProps } from './Links';
import { useWaysIn } from './useWaysIn';
import { Wordmark, wordWidth } from './Wordmark';
import { useAuth } from '../store/auth';
import { cover } from '../lib/cover';
import { SITE } from '../lib/legal';
import { ledgerLight as c } from '../theme/tokens';
import { LEDGER_FONTS } from '../theme/ledger';

/* Ledger's landing: a desk in window light with a task list, a calendar, a calculator and a green ledger. On wide screens
   it fills the page, with the name and the ways in on its empty side; on phones it sits above them. The picture is our own
   render, and like the Playful landing it looks the same in light and dark. */

const WIDE = { src: require('../../assets/landing/ledger-wide.webp') as number, w: 2560, h: 1600 };
const CLOSE = { src: require('../../assets/landing/ledger-phone.webp') as number, w: 1320, h: 1320 };
const DESK = '#C9C8C3'; // the picture's shaded side, there from the first frame
const ease = Easing.bezier(0.22, 1, 0.36, 1);
const font = { text: LEDGER_FONTS.BricolageGrotesque_400Regular, strong: LEDGER_FONTS.BricolageGrotesque_700Bold };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const ALT = 'A desk in window light: a weekly task list, a calendar, a calculator and a green ledger with an ampersand on its cover';

function Photo({ w, h, wide, reduce }: { w: number; h: number; wide: boolean; reduce: boolean }) {
  const pic = wide || w / h > 2.4 ? WIDE : CLOSE;
  const spot = cover({ w, h }, pic, wide ? 0.3 : 0.5, wide ? 0.5 : 0.7);
  const seen = useSharedValue(0);
  const show = () => { seen.value = withTiming(1, { duration: reduce ? 200 : 1400, easing: ease }); };
  // it settles very slightly as it appears
  const fade = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ scale: reduce ? 1 : 1.03 - 0.03 * seen.value }] }));
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: DESK }}>
      <Animated.View style={[{ position: 'absolute' }, spot, fade]}>
        <Image source={pic.src} onLoad={show} accessibilityLabel={ALT} accessibilityIgnoresInvertColors style={{ width: spot.width, height: spot.height }} />
      </Animated.View>
    </View>
  );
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
  // on phones the picture takes what the words leave, within reason
  const photo = clamp(H - (text || 466) - insets.bottom, 176, Math.max(460, H * 0.58));

  const all = useAnimatedStyle(() => ({ opacity: interpolate(out.value, [0, 1], [1, 0], 'clamp') }));
  const corner = useAnimatedStyle(() => ({ opacity: interpolate(out.value, [0, 0.4], [1, 0], 'clamp') }));
  const rise = (n: number) => (reduce ? undefined : FadeInDown.delay(150 + n * 140).duration(900).easing(ease));

  const words = (
    <View onLayout={(e) => setText(Math.ceil(e.nativeEvent.layout.height))} style={wide ? { width: column } : { width: column + side * 2, alignSelf: 'center', paddingHorizontal: side, paddingTop: 26, paddingBottom: 24 }}>
      <Animated.View entering={rise(0)}>
        {welcome ? <Text style={[styles.say, { marginBottom: 14 }]}>{welcome}</Text> : null}
        <View accessible accessibilityRole="header" accessibilityLabel="Plan & Figure">
          <Wordmark word="plan" cap={cap} color={c.ink} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: cap * 0.2, marginTop: cap * 0.34 }}>
            <AmpKey size={key} shadow={false} ink={c.ink} fill="#FFFFFF" edge={c.edge} />
            <Wordmark word="figure" cap={cap} color={c.ink} />
          </View>
        </View>
        <Text style={[styles.say, { marginTop: wide ? cap * 0.44 : 22, fontSize: wide ? clamp(W * 0.0145, 17, 21) : 16, lineHeight: wide ? clamp(W * 0.021, 25, 30) : 23 }]}>
          Tasks, calendar, calculator and notes, kept together in one place.
        </Text>
      </Animated.View>
      {!authReady ? null : signedIn ? (
        <Animated.View entering={rise(1)} style={[styles.ways, wide ? { maxWidth: 340, marginTop: 26 } : { marginTop: 18 }]}>
          <Bouncy still accessibilityRole="button" accessibilityLabel="Enter Plan & Figure" onPress={() => enter('app')} style={[styles.way, styles.main]}>
            <Text style={[styles.wayText, { color: '#FFFFFF' }]}>Start planning</Text>
          </Bouncy>
          <Bouncy still accessibilityRole="button" accessibilityLabel="Enter Plan & Figure with a guided tour" onPress={() => enter('tour')} style={styles.way}>
            <Text style={styles.wayText}>Take the tour</Text>
          </Bouncy>
        </Animated.View>
      ) : (
        <Animated.View entering={rise(1)} style={[styles.ways, wide ? { maxWidth: 340, marginTop: 26 } : { marginTop: 18 }]}>
          {google ? <GoogleButton dark={false} square /> : null}
          <Bouncy still accessibilityRole="button" accessibilityLabel="Sign in with your email" onPress={() => useAuth.getState().openAccount()} style={[styles.way, styles.main]}>
            <Mail size={18} color="#FFFFFF" />
            <Text style={[styles.wayText, { color: '#FFFFFF' }]}>Sign in with your email</Text>
          </Bouncy>
          <Bouncy still accessibilityRole="button" accessibilityLabel={demo ? 'Keep going as a demo user' : 'Try it as a demo user'} onPress={tryDemo} style={styles.way}>
            <Text style={styles.wayText}>{demo ? 'Keep going as a demo user' : 'Try it as a demo user'}</Text>
          </Bouncy>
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
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: wide ? DESK : c.bg }, all]} accessibilityViewIsModal aria-modal>
      {wide ? <View style={StyleSheet.absoluteFill}><Photo w={W} h={H} wide reduce={reduce} /></View> : null}
      <ScrollView style={StyleSheet.absoluteFill} showsVerticalScrollIndicator={false} contentContainerStyle={wide ? { flexGrow: 1, justifyContent: 'center', paddingLeft: side, paddingTop: 76, paddingBottom: 32 } : { flexGrow: 1, paddingBottom: insets.bottom }}>
        {wide ? null : <Photo w={W} h={photo} wide={false} reduce={reduce} />}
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
  wayText: { fontFamily: font.strong, fontSize: 16, color: c.ink },
  fine: { fontFamily: font.text, fontSize: 13, lineHeight: 19, color: '#33343A', marginTop: 2 },
  link: { fontFamily: font.strong, textDecorationLine: 'underline' },
  get: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingLeft: 12, paddingRight: 16, borderRadius: 6, borderWidth: 1, borderColor: c.edge, backgroundColor: '#FFFFFF' },
});
