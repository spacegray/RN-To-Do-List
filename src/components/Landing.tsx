import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, {
  Easing, FadeIn, FadeInDown, LinearTransition, SlideInLeft, SlideInRight, ZoomIn,
  interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Bouncy } from './Bouncy';
import { AmpKey } from './AmpKey';
import { FloatingOrb, ORBS } from './Orbs';
import { GoogleButton } from './AccountSheet';
import { openInstall, useCanInstall } from './InstallApp';
import { Bell, Calc, Check, Download, ListCheck, Mail } from './Icons';
import { Wordmark, wordCap, wordWidth } from './Wordmark';
import { faces as font, palette } from '../theme/tokens';
import { useUI } from '../store/ui';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { startDemo } from '../store/account';
import { contrast } from '../theme/accents';
import { isSupabaseConfigured } from '../lib/supabase';
import { googleClientId } from '../lib/googleSignIn';
import { SITE } from '../lib/legal';
import { linkProps } from './Links';
import { HeroPanel, heroPoints, isLightFill } from './HeroPanel';

/* Landing view: an ombre (Oat by default, picked in the color panel) full of the app's orbs, a giant "Plan / & Figure." title, a small
   cluster of the app's tools and ways in: sign in, or try it as a demo user. Leaving it, the text lifts away, the orbs part like
   clouds (one cluster drifts into the top-right corner where the app's own orbs live) and the fill
   fades to the grid underneath. Colors here are fixed: it is art, so it looks the same in both themes. */

const INK = palette.ink;
const PAPER = '#FFFDF6';
const ease = Easing.bezier(0.22, 1, 0.36, 1); // ease-out-quint: long, soft landings
const glideIn = Easing.bezier(0.4, 0.2, 0.2, 1); // the words cross the whole screen, so they spread the distance out more evenly
const bounce = Easing.bezier(0.34, 1.8, 0.5, 1); // overshoots, then rests (springs don't play on the web)

/** Entrance choreography in ms ([delay, duration]). It starts right away but moves
 * slowly: four moves, each a whole group, overlapping, at rest in about 3.5 s. */
const T = {
  title: [60, 2000] as const, // "Plan" from the left, "& Figure." from the right
  tools: [600, 1700] as const, // list, calculator and reminder rise as one piece
  bell: [2000, 800] as const, // then the bell pops in, a little too big, and settles
  points: [1250, 1500] as const,
  actions: [1700, 1400] as const,
  exit: 2600,
};

const OAT = '#E4D9C6';
const todos = [['Book the flights', true], ['Send the invoice', true], ['Plan the week', false]] as const;

/** A list, a calculator and a reminder, laid over each other like papers on a desk: fine lines and soft shadows. */
function Cluster({ s, drift }: { s: number; drift: SharedValue<number> }) {
  const sway = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * (drift.value - 0.5) }, { rotate: `${1.2 * (drift.value - 0.5)}deg` }] }));
  const card = { position: 'absolute' as const, borderRadius: 13 * s, boxShadow: `0px ${1 * s}px ${2 * s}px rgba(17,17,17,0.18), 0px ${10 * s}px ${24 * s}px rgba(17,17,17,0.2)` };
  const keys = [OAT, OAT, OAT, palette.blue, OAT, OAT, OAT, palette.blue, OAT, OAT, OAT, palette.coral];
  return (
    <Animated.View style={[{ width: 236 * s, height: 160 * s }, sway]} aria-hidden>
      {/* the three rise together, as one piece */}
      <Animated.View entering={FadeInDown.delay(T.tools[0]).duration(T.tools[1]).easing(ease)} style={StyleSheet.absoluteFill}>
        {/* the list */}
        <View style={[card, { left: 6 * s, top: 14 * s, width: 128 * s, height: 122 * s, backgroundColor: PAPER, padding: 13 * s, transform: [{ rotate: '-4deg' }] }]}>
          <Text style={{ fontFamily: font.black, fontSize: 14 * s, lineHeight: 18 * s, color: INK }}>Today</Text>
          <View style={{ gap: 8 * s, marginTop: 8 * s }}>
            {todos.map(([text, done]) => (
              <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 * s }}>
                <View style={{ width: 11 * s, height: 11 * s, borderRadius: 6 * s, borderWidth: 1.2 * s, borderColor: done ? palette.violet : '#8B8892', backgroundColor: done ? palette.violet : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {done ? <Check size={8 * s} color="#FFFFFF" /> : null}
                </View>
                <Text style={{ fontFamily: font.medium, fontSize: 9 * s, lineHeight: 12 * s, color: done ? '#77747F' : INK, textDecorationLine: done ? 'line-through' : 'none' }}>{text}</Text>
              </View>
            ))}
          </View>
        </View>
        {/* the calculator */}
        <View style={[card, { left: 126 * s, top: 0, width: 90 * s, height: 126 * s, backgroundColor: palette.night, padding: 10 * s, transform: [{ rotate: '4deg' }] }]}>
          <Text style={{ color: PAPER, fontFamily: font.mono, fontSize: 17 * s, lineHeight: 24 * s, textAlign: 'right' }}>1,284</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 * s, marginTop: 9 * s }}>
            {keys.map((color, k) => <View key={k} style={{ width: 13.5 * s, height: 13.5 * s, borderRadius: 7 * s, backgroundColor: color }} />)}
          </View>
        </View>
        {/* the reminder */}
        <View style={[card, { left: 72 * s, top: 104 * s, width: 118 * s, height: 46 * s, backgroundColor: palette.lime, paddingLeft: 12 * s, justifyContent: 'center', transform: [{ rotate: '-1.5deg' }] }]}>
          <Text style={{ fontFamily: font.black, fontSize: 12 * s, lineHeight: 15 * s, color: INK }}>Dinner with Sam</Text>
          <Text style={{ fontFamily: font.mono, fontSize: 9.5 * s, lineHeight: 13 * s, color: INK, marginTop: 1 * s }}>Today, 7:00 pm</Text>
        </View>
      </Animated.View>
      {/* its bell, last */}
      <Animated.View entering={ZoomIn.delay(T.bell[0]).duration(T.bell[1]).easing(bounce)} style={{ position: 'absolute', left: 181 * s, top: 111 * s }}>
        <View style={[card, { position: 'relative', width: 32 * s, height: 32 * s, borderRadius: 16 * s, backgroundColor: palette.violet, alignItems: 'center', justifyContent: 'center' }]}>
          <Bell size={16 * s} color="#FFFFFF" />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

// On web, `overflow: hidden` still lets the browser scroll the box (focus or a click inside the
// sliding colour panel nudged it sideways, exposing the app at the edge); `clip` can't be scrolled.
const CLIP = (process.env.EXPO_OS === 'web' ? 'clip' : 'hidden') as 'hidden';

const points = [
  { text: 'Smart lists, on track', Icon: ListCheck },
  { text: "A calc that's always mathing", Icon: Calc },
  { text: 'Notes that remind you', Icon: Bell },
];

export function Landing() {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const close = useUI((s) => s.closeLanding);
  const canInstall = useCanInstall();
  const openTour = useUI((s) => s.openTour);
  // someone who has been here before gets a welcome back (with their first name once they're signed in)
  const [returning] = useState(() => useUI.getState().seenLanding);
  const firstName = useAuth((s) => s.profile?.display_name?.trim().split(/\s+/)[0] ?? null);
  const uid = useAuth((s) => s.session?.user.id ?? null);
  const resting = useAuth((s) => s.resting);
  const authReady = useAuth((s) => s.ready);
  const providers = useAuth((s) => s.providers);
  // signed in, and this device has been set up for that account (nobody else's things are on it any more)
  const mine = useSync((s) => !!uid && s.userId === uid);
  const signedIn = !!uid || resting || !isSupabaseConfigured;
  const demo = useUI((s) => s.demo);
  useEffect(() => { if (!signedIn) void useAuth.getState().loadProviders(); }, [signedIn]);
  const kicker = returning && (signedIn || demo) ? (firstName ? `Welcome back, ${firstName}` : 'Welcome back') : 'Tasks · Calculator · Notes';
  const out = useSharedValue(0);
  const drift = useSharedValue(0.5);
  const appear = useSharedValue(0); // color-panel fade-in
  const leaving = useRef(false);

  // hero colors from the color panel; a change crossfades over the previous gradient
  const heroFill = useUI((st) => st.heroFill);
  const heroDir = useUI((st) => st.heroDir);
  const [layers, setLayers] = useState([{ key: 0, fill: heroFill, dir: heroDir }]);
  const top = layers[layers.length - 1];
  if (top.fill !== heroFill || top.dir !== heroDir) setLayers([top, { key: top.key + 1, fill: heroFill, dir: heroDir }]);
  // text flips to ink on light fills so it keeps its contrast
  const light = isLightFill(heroFill);
  const fg = light ? INK : '#FFFFFF';
  const fgSoft = light ? '#3D3B45' : 'rgba(255,255,255,0.92)';
  // the usual accent, unless the picked colors are too close to it to read the name
  const pop = light ? palette.violet : palette.lime;
  const accent = heroFill.reduce((sum, f) => sum + contrast(pop, f), 0) / heroFill.length >= 3 ? pop : fg;

  // the color-panel launcher's fade-in (with panelFade below, so it also fades out on leaving)
  useEffect(() => {
    appear.value = reduce ? 1 : withDelay(T.actions[0], withTiming(1, { duration: T.actions[1] }));
  }, [reduce, appear]);

  useEffect(() => {
    if (!reduce) drift.value = withDelay(3400, withRepeat(withTiming(1, { duration: 6250, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [reduce, drift]);

  // Everything scales from one factor set by the tighter of width and height, so the column grows
  // on big screens but always fits; each part has its own cap so nothing spreads past its margins.
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const wide = W >= 860 && W / H >= 1.15; // title moves left of the cluster, list and buttons
  const g = wide ? Math.min(W / 1280, H / 800) : Math.min(W / 390, H / 820);
  // The logo. "Figure." sets the size (`cap` is how tall its F is), beside a smaller "&" key. On wide screens "Plan" is
  // drawn as wide as that whole line; on phones, which have less height to spare, it's three quarters of it (less on short ones).
  const cap = wide ? clamp(Math.min(W * 0.074, H * 0.12), 66, 124) : Math.min(W * 0.148, H * 0.078, 90);
  const key = cap * (wide ? 0.98 : 0.84);
  const keyGap = cap * 0.2;
  const lineWidth = key + keyGap + wordWidth('figure', cap);
  const planCap = wordCap('plan', lineWidth * (wide ? 1 : H < 700 ? 0.6 : 0.75));
  const tight = !wide && !signedIn && H < 860; // three ways in need the room the feature list takes
  const s = wide ? clamp(g * 1.5, 1.15, 2) * 1.15 : clamp(g, 0.72, 1.7) * (tight && H < 600 ? 0.8 : 1.15); // tool cluster, 15% fuller at rest
  const t = wide ? clamp(g * 1.1, 1, 1.45) : clamp(g, 0.95, 1.3); // body text and buttons
  const gap = clamp(g, 0.85, 1.4); // vertical spacing
  const doors = Math.min(320, W - 40) * (wide ? Math.min(t, 1.15) : 1);

  // hover drift (web pointers): the title and cluster lean gently toward the cursor, in opposite directions
  const px = useSharedValue(0);
  const py = useSharedValue(0);
  const onPointerMove = (e: { nativeEvent: { pageX?: number; pageY?: number; clientX?: number; clientY?: number } }) => {
    if (reduce) return;
    const x = e.nativeEvent.pageX ?? e.nativeEvent.clientX ?? W / 2;
    const y = e.nativeEvent.pageY ?? e.nativeEvent.clientY ?? H / 2;
    px.value = withTiming((x / W) * 2 - 1, { duration: 865, easing: ease });
    py.value = withTiming((y / H) * 2 - 1, { duration: 865, easing: ease });
  };
  // after a finger lifts, the orbs drift back to rest (a mouse keeps its last position)
  const settle = (e?: { nativeEvent?: { pointerType?: string } }) => {
    if (reduce || (e?.nativeEvent?.pointerType && e.nativeEvent.pointerType !== 'touch')) return;
    px.value = withTiming(0, { duration: 1800, easing: ease });
    py.value = withTiming(0, { duration: 1800, easing: ease });
  };
  // web gets pointer events for mouse, pen and touch; native gets touches (observed, not claimed, so taps still land)
  const follow = process.env.EXPO_OS === 'web'
    ? { onPointerMove, onPointerDown: onPointerMove, onPointerUp: settle, onPointerCancel: settle }
    : { onTouchStart: onPointerMove, onTouchMove: onPointerMove, onTouchEnd: () => settle(), onTouchCancel: () => settle() };
  const titleLean = useAnimatedStyle(() => ({ transform: [{ translateX: px.value * 10 }, { translateY: py.value * 6 }] }));
  const clusterLean = useAnimatedStyle(() => ({ transform: [{ translateX: -px.value * 14 }, { translateY: -py.value * 8 }, { rotate: `${px.value * 1.5}deg` }] }));
  const orbLean = useAnimatedStyle(() => ({ transform: [{ translateX: px.value * 18 }, { translateY: py.value * 12 }] }));
  const glide = LinearTransition.duration(900).easing(ease);

  const leave = (tour: boolean) => {
    if (leaving.current) return;
    leaving.current = true;
    const done = () => {
      close();
      if (tour) setTimeout(openTour, 2400); // after the tab bar has glided open
    };
    out.value = withTiming(1, { duration: reduce ? 450 : T.exit, easing: Easing.inOut(Easing.cubic) }, (f) => { if (f) scheduleOnRN(done); });
  };

  // Signing in from here goes straight in; arriving already signed in waits for "Start planning". Either way the app only
  // shows once the device is this account's, so what someone else left on it is never seen.
  const [wants, setWants] = useState<'app' | 'tour' | null>(null);
  const [wasOut, setWasOut] = useState(false);
  if (authReady && !signedIn && !wasOut) setWasOut(true);
  if (wasOut && signedIn && !wants) setWants('app');
  useEffect(() => { if (wants && (mine || !uid)) leave(wants === 'tour'); });
  const enter = (to: 'app' | 'tour') => {
    const { conflict, unsaved } = useSync.getState();
    if (!mine && (conflict || unsaved)) useAuth.setState({ sheet: conflict ? 'account' : 'unsaved' }); // still to answer
    setWants(to);
  };
  const tryDemo = () => { if (startDemo()) leave(!useUI.getState().seenTour); };
  // chosen from the "some changes aren't saved" sheet
  useEffect(() => useUI.subscribe((s, p) => { if (s.demo && !p.demo) leave(!s.seenTour); }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const fill = useAnimatedStyle(() => ({ opacity: interpolate(out.value, [0.2, 0.8], [1, 0], 'clamp') }));
  const panelFade = useAnimatedStyle(() => ({ opacity: appear.value * interpolate(out.value, [0, 0.2], [1, 0], 'clamp') }));
  const content = useAnimatedStyle(() => ({
    opacity: interpolate(out.value, [0, 0.4], [1, 0], 'clamp'),
    transform: [{ translateY: interpolate(out.value, [0, 0.4], [0, -32], 'clamp') }],
  }));

  return (
    <View style={[StyleSheet.absoluteFill, { overflow: CLIP }]} accessibilityViewIsModal aria-modal {...follow}>
      {/* the fill is there from the first frame (no fade-in), so the app underneath never shows through on load */}
      <Animated.View style={[StyleSheet.absoluteFill, fill]}>
        {layers.map((l) => (
          <Animated.View key={l.key} entering={l.key ? FadeIn.duration(700).easing(ease) : undefined} style={StyleSheet.absoluteFill}>
            <LinearGradient colors={l.fill as unknown as readonly [string, string, ...string[]]} {...heroPoints(l.dir)} style={StyleSheet.absoluteFill} />
          </Animated.View>
        ))}
      </Animated.View>
      {/* no clip here: this layer leans with the pointer, so its own edge would slide into view; the root clips instead */}
      <Animated.View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }, orbLean]}>
        {ORBS.map((o, i) => <FloatingOrb key={i} orb={o} i={i} out={out} drift={drift} px={px} py={py} reduce={reduce} />)}
      </Animated.View>

      <Animated.View style={[styles.column, { paddingTop: insets.top + (wide ? 24 : 68), paddingBottom: insets.bottom + 24 }, content]}>
        <View style={{ flex: wide ? 1.15 : 1.35 }} />
        <Animated.View layout={glide} style={wide ? [styles.row, { gap: clamp(W * 0.06, 48, 120) }] : { alignItems: 'center' }}>
          {/* title block: kicker, "Plan", then the "&" key and "Figure." */}
          <Animated.View
            layout={glide}
            style={{ alignItems: wide ? 'flex-start' : 'center' }}
          >
            {/* the smallest phones have no room for it beside the Site Themes button */}
            {W < 350 ? null : <Animated.Text entering={FadeIn.delay(T.title[0]).duration(T.title[1])} style={[styles.kicker, { color: fgSoft, fontSize: 12 * t, letterSpacing: 2 * t, marginBottom: wide ? 8 * gap : 0 }]}>{kicker}</Animated.Text>}
            <Animated.View accessible accessibilityRole="header" accessibilityLabel="Plan & Figure" style={[{ alignItems: wide ? 'flex-start' : 'center', marginTop: 10 * gap }, titleLean]}>
              <Animated.View entering={SlideInLeft.delay(T.title[0]).duration(T.title[1]).easing(glideIn)}>
                <Wordmark word="plan" cap={planCap} color={fg} />
              </Animated.View>
              <Animated.View entering={SlideInRight.delay(T.title[0]).duration(T.title[1]).easing(glideIn)} style={{ flexDirection: 'row', alignItems: 'center', gap: keyGap, marginTop: cap * 0.3, marginBottom: cap * 0.28 }}>
                <AmpKey size={key} />
                <Wordmark word="figure" cap={cap} color={accent} />
              </Animated.View>
            </Animated.View>
          </Animated.View>

          {/* content block: cluster, feature list, buttons */}
          <Animated.View layout={glide} style={{ alignItems: wide ? 'flex-start' : 'center', marginTop: wide ? 0 : 18 * gap }}>
            <Animated.View style={clusterLean}>
              <Cluster s={s} drift={drift} />
            </Animated.View>

            {/* one block, icons in a line; the block itself is centred on phones */}
            {tight ? null : (
              <Animated.View entering={FadeInDown.delay(T.points[0]).duration(T.points[1]).easing(ease)} style={{ alignItems: 'flex-start', marginTop: 16 * gap + (wide ? 8 : 0), gap: 10 * t }}>
                {points.map(({ text, Icon }) => (
                  <View key={text} style={[styles.point, { gap: 10 * t }]}>
                    <View style={[styles.pointIcon, { borderColor: fg, width: 28 * t, height: 28 * t, borderRadius: 14 * t }]}><Icon size={15 * t} color={fg} /></View>
                    <Text style={[styles.pointText, { color: fg, fontSize: 14 * t }]} numberOfLines={1}>{text}</Text>
                  </View>
                ))}
              </Animated.View>
            )}

            {!authReady ? null : signedIn ? (
              <Animated.View entering={FadeInDown.delay(T.actions[0]).duration(T.actions[1]).easing(ease)} style={[styles.actions, { marginTop: 26 * gap, gap: 12 * t, justifyContent: wide ? 'flex-start' : 'center' }]}>
                <Bouncy accessibilityRole="button" accessibilityLabel="Enter Plan & Figure" onPress={() => enter('app')} style={[styles.enter, { height: 52 * t, borderRadius: 26 * t, paddingHorizontal: 24 * t, boxShadow: `3px 3px 0px ${INK}` }]}>
                  <Text style={[styles.enterText, { fontSize: 15 * t }]}>Start planning →</Text>
                </Bouncy>
                <Bouncy still accessibilityRole="button" accessibilityLabel="Enter Plan & Figure with a guided tour" onPress={() => enter('tour')} style={[styles.demo, { borderColor: fg, height: 52 * t, borderRadius: 26 * t, paddingHorizontal: 20 * t }]}>
                  <Text style={[styles.demoText, { color: fg, fontSize: 15 * t }]}>Take the tour</Text>
                </Bouncy>
              </Animated.View>
            ) : (
              <Animated.View entering={FadeInDown.delay(T.actions[0]).duration(T.actions[1]).easing(ease)} style={{ width: doors, marginTop: (tight ? 16 : 22) * gap, gap: 8 }}>
                {providers.includes('google') && googleClientId ? <GoogleButton dark={false} /> : null}
                <Bouncy accessibilityRole="button" accessibilityLabel="Sign in with your email" onPress={() => useAuth.getState().openAccount()} style={[styles.enter, styles.door, { boxShadow: `3px 3px 0px ${INK}` }]}>
                  <Mail size={18} color={INK} />
                  <Text style={styles.enterText}>Sign in with your email</Text>
                </Bouncy>
                <Bouncy still accessibilityRole="button" accessibilityLabel={demo ? 'Keep going as a demo user' : 'Try it as a demo user'} onPress={tryDemo} style={[styles.demo, styles.door, { borderColor: fg, borderStyle: 'dashed' }]}>
                  <Text style={[styles.demoText, { color: fg }]}>{demo ? 'Keep going as a demo user' : 'Try it as a demo user'}</Text>
                </Bouncy>
                <Text style={[styles.fine, { color: fg, textAlign: wide ? 'left' : 'center' }]}>
                  The demo stays on this device until you make an account. By continuing you agree to the{' '}
                  <Text {...linkProps(`${SITE}/terms`)} style={styles.fineLink}>Terms</Text>
                  {' '}and{' '}
                  <Text {...linkProps(`${SITE}/privacy`)} style={styles.fineLink}>Privacy Policy</Text>.
                </Text>
              </Animated.View>
            )}
          </Animated.View>
        </Animated.View>
        <View style={{ flex: 1 }} />
      </Animated.View>

      {/* full-screen layer that must let clicks through to the buttons: react-native-web drops 'box-none' given
          as a style (it then swallows every click), so it is passed as the prop, on a plain View; the fade is on the launcher */}
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        {canInstall ? (
          <Animated.View style={[styles.getSpot, { top: insets.top + 16 }, panelFade]}>
            <Bouncy accessibilityRole="button" accessibilityLabel="Download the app" onPress={openInstall} style={[styles.get, { borderColor: fg }]}>
              <Download size={18} color={fg} />
              {/* the smallest phones only have room for one word beside Site Themes */}
              <Text style={[styles.getText, { color: fg }]}>{W < 370 ? 'Download' : 'Download the app'}</Text>
            </Bouncy>
          </Animated.View>
        ) : null}
        <HeroPanel ink={fg} top={insets.top} fade={panelFade} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  getSpot: { position: 'absolute', left: 16 },
  get: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, paddingLeft: 10, paddingRight: 14, borderRadius: 20, borderWidth: 2, backgroundColor: 'rgba(255,255,255,0.22)' },
  getText: { fontFamily: font.bold, fontSize: 14 },
  column: { ...StyleSheet.absoluteFill, alignItems: 'center', paddingHorizontal: 20 },
  kicker: { fontFamily: font.mono, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', color: 'rgba(255,255,255,0.92)' },
  point: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pointIcon: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pointText: { fontFamily: font.mono, fontSize: 13, color: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap' },
  enter: { height: 52, paddingHorizontal: 24, borderRadius: 26, borderWidth: 2, borderColor: INK, backgroundColor: palette.lime, alignItems: 'center', justifyContent: 'center' },
  enterText: { fontFamily: font.black, fontSize: 15, color: INK },
  door: { flexDirection: 'row', gap: 8, height: 50, borderRadius: 25 },
  fine: { fontFamily: font.medium, fontSize: 12, lineHeight: 17, marginTop: 2 },
  fineLink: { fontFamily: font.bold, textDecorationLine: 'underline' },
  demo: { height: 52, paddingHorizontal: 20, borderRadius: 26, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  demoText: { fontFamily: font.bold, fontSize: 15, color: '#fff' },
});
