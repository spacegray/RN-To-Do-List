import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Bouncy } from './Bouncy';
import { useTheme } from '../theme/useTheme';
import { font, motion, radius, stroke, type } from '../theme/tokens';
import { themed } from '../theme/styles';
import { useNotes } from '../store/notes';
import { useUI } from '../store/ui';
import { useEscape } from '../lib/useEscape';
import { inTheOpen, measureTarget, placeOf, showTarget, stepsOn, tourSteps, type Rect, type TourStep } from './tour';

const PAD = 6;

/** After the landing, how long the page gets to settle before its walkthrough opens. */
const SETTLE = 1200;

/** The first visit's walkthrough waits until the page is clear: never over an open doc or sheet, or while someone is typing. */
function useFirstTour() {
  const waiting = useUI((s) => s.tourWaiting);
  useEffect(() => {
    if (!waiting) return;
    const since = Date.now();
    const t = setInterval(() => {
      const s = useUI.getState();
      if (Date.now() - since < SETTLE || s.tourOpen || s.landingOpen || s.saver || s.missionOpen || useNotes.getState().editingId) return;
      if (tourSteps[placeOf(s)].some((x) => inTheOpen(x.target))) s.openTour();
    }, 400);
    return () => clearInterval(t);
  }, [waiting]);
}

/** The "?" walkthrough: dims the page, springs a ring to each thing on it, and says in a line or two what it's for. */
export function HelpTour() {
  const c = useTheme();
  const { tourOpen, tourStep, setTourStep, closeTour } = useUI();
  const place = useUI(placeOf);
  const { width, height } = useWindowDimensions();
  const [steps, setSteps] = useState<TourStep[]>([]);
  const step = steps[Math.min(tourStep, steps.length - 1)] as TourStep | undefined;
  const target = step?.target;
  const [rect, setRect] = useState<Rect | null>(null);
  const [cardH, setCardH] = useState(220);
  useFirstTour();

  // what's on the page is known once the tools it was opened from have folded away
  useEffect(() => {
    if (!tourOpen) return;
    let alive = true;
    const t = setTimeout(() => { void stepsOn(place).then((s) => { if (alive) { if (s.length) setSteps(s); else closeTour(); } }); }, 80);
    return () => { alive = false; clearTimeout(t); setSteps([]); setRect(null); };
  }, [tourOpen, place, closeTour]);

  const rx = useSharedValue(0), ry = useSharedValue(0), rw = useSharedValue(0), rh = useSharedValue(0), ro = useSharedValue(0);

  useEffect(() => {
    if (!tourOpen || !target) return;
    let alive = true;
    let last = '';
    showTarget(target);
    const put = async () => {
      const r = await measureTarget(target);
      if (!alive) return;
      const key = r ? `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}` : 'none';
      if (key === last) return;
      last = key;
      setRect(r);
      if (r) {
        // the ring stays on the screen when what it's around doesn't
        const [l, t] = [Math.max(4, r.x - PAD), Math.max(4, r.y - PAD)];
        rx.value = withSpring(l, motion.spring); ry.value = withSpring(t, motion.spring);
        rw.value = withSpring(Math.min(width - 4, r.x + r.width + PAD) - l, motion.spring); rh.value = withSpring(Math.min(height - 4, r.y + r.height + PAD) - t, motion.spring);
        ro.value = withTiming(1, { duration: motion.base });
      } else ro.value = withTiming(0, { duration: motion.fast });
    };
    // measure again once the screen has finished sliding in and fonts have loaded, so the ring isn't left where the
    // target was mid-animation (seen when the tour opens at the same moment as the screen)
    const timers = [40, 350, 900].map((ms) => setTimeout(put, ms));
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, [tourOpen, target, width, height, rx, ry, rw, rh, ro]);

  // keyboard focus goes to Next: otherwise it stays on the "?" button behind the tour, and Enter restarts the tour
  const nextBtn = useRef<{ focus?: () => void } | null>(null);
  useEffect(() => {
    if (!tourOpen || Platform.OS !== 'web') return;
    const t = setTimeout(() => nextBtn.current?.focus?.(), 60);
    return () => clearTimeout(t);
  }, [tourOpen, tourStep, steps]);

  const next = () => (tourStep < steps.length - 1 ? setTourStep(tourStep + 1) : closeTour());
  const back = () => tourStep > 0 && setTourStep(tourStep - 1);

  useEscape(closeTour, tourOpen);
  useEffect(() => {
    if (!tourOpen || Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const ring = useAnimatedStyle(() => ({ opacity: ro.value, left: rx.value, top: ry.value, width: rw.value, height: rh.value }));

  if (!tourOpen) return null;

  // the card goes under what it's about, else over it, else at the bottom of the screen
  const cardW = Math.min(width - 32, 460);
  const below = rect ? rect.y + rect.height + PAD + 14 : height * 0.3;
  const above = rect ? rect.y - PAD - 14 - cardH : 0;
  const fits = below + cardH <= height - 20;
  const top = fits ? below : above >= 20 ? above : Math.max(20, height - cardH - 20);
  const left = rect && (fits || above >= 20) ? Math.max(16, Math.min(rect.x + rect.width / 2 - cardW / 2, width - cardW - 16)) : (width - cardW) / 2;

  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(180)} style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]} onPress={closeTour} accessibilityRole="button" accessibilityLabel="Close the tour" />
      <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: c.lime }, ring]} />
      {step ? <Animated.View
        key={`${place}-${tourStep}`}
        entering={FadeIn.duration(220)}
        onLayout={(e) => setCardH(e.nativeEvent.layout.height)}
        style={[styles.card, { top, left, width: cardW, backgroundColor: c.card, borderColor: c.edge, shadowColor: c.edge }]}
      >
        <Text style={[type.label, styles.count, { color: c.violet }]}>{tourStep + 1} of {steps.length}</Text>
        <Text style={[type.title, styles.title, { color: c.ink }]} accessibilityRole="header">{step.title}</Text>
        <Text style={[styles.body, { color: c.ink }]}>{step.body}</Text>
        <View style={styles.nav}>
          <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {steps.map((_, i) => (
              <View key={i} style={[styles.dot, { backgroundColor: i === tourStep ? c.violet : c.muted, width: i === tourStep ? 18 : 7, opacity: i === tourStep ? 1 : 0.4 }]} />
            ))}
          </View>
          <View style={styles.btns}>
            {tourStep > 0 ? (
              <Bouncy onPress={back} accessibilityRole="button" style={[styles.btn, { borderColor: c.edge }]}>
                <Text style={[styles.btnText, { color: c.ink }]}>Back</Text>
              </Bouncy>
            ) : (
              <Bouncy onPress={closeTour} accessibilityRole="button" style={[styles.btn, { borderColor: c.edge }]}>
                <Text style={[styles.btnText, { color: c.ink }]}>Skip</Text>
              </Bouncy>
            )}
            <Bouncy ref={nextBtn as never} onPress={next} accessibilityRole="button" style={[styles.btn, { backgroundColor: c.ink, borderColor: c.edge }]}>
              <Text style={[styles.btnText, { color: c.inverseInk }]}>{tourStep < steps.length - 1 ? 'Next →' : 'Done'}</Text>
            </Bouncy>
          </View>
        </View>
      </Animated.View> : null}
    </Animated.View>
  );
}

const styles = themed({
  ring: { position: 'absolute', borderWidth: 3, borderRadius: radius.lg },
  card: { position: 'absolute', borderWidth: stroke, borderRadius: radius.lg, padding: 20, shadowOffset: { width: 6, height: 6 }, shadowOpacity: 1, shadowRadius: 0, elevation: 6 },
  count: { fontSize: 14, lineHeight: 18 },
  title: { fontSize: 26, lineHeight: 32, marginTop: 4 },
  body: { fontFamily: font.medium, fontSize: 18, lineHeight: 26, marginTop: 6 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 },
  dots: { flexDirection: 'row', gap: 4, alignItems: 'center', flexShrink: 1, flexWrap: 'wrap' },
  dot: { height: 7, borderRadius: 4 },
  btns: { flexDirection: 'row', gap: 8 },
  btn: { minHeight: 48, paddingHorizontal: 20, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  btnText: { fontFamily: font.bold, fontSize: 16 },
});
