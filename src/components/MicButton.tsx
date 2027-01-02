import { useEffect, useRef, useState } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Bouncy } from './Bouncy';
import { Mic } from './Icons';
import { canListen, listen, type SpeechProblem } from '../lib/speech';
import { useTheme } from '../theme/useTheme';
import { stroke } from '../theme/tokens';
import { round, themed } from '../theme/styles';
import { useUI } from '../store/ui';

const SAY: Record<SpeechProblem, string> = {
  blocked: "The microphone is blocked. Allow it for this site in your browser's settings.",
  off: "Voice typing isn't available here. On an iPhone, turn on Dictation in Settings, General, Keyboard.",
  nothing: "Didn't hear anything. Tap the microphone and try again.",
  offline: 'Voice typing needs an internet connection.',
  failed: "Voice typing isn't working in this browser right now.",
};

/**
 * Tap to talk, tap again to stop. Hidden where the browser can't turn speech into text (Firefox, and the phone apps, whose
 * keyboards have their own microphone).
 */
export function MicButton({ label, onStart, onText, onStop, size = 46, style }: {
  label: string;
  onStart?: () => void;
  /** called as words arrive, with everything heard since the tap */
  onText: (heard: { settled: string; guess: string }) => void;
  onStop?: () => void;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const reduce = useReducedMotion();
  const [on, setOn] = useState(false);
  const session = useRef<{ stop: () => void } | null>(null);
  const latest = useRef({ onText, onStop });
  useEffect(() => { latest.current = { onText, onStop }; });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; session.current?.stop(); }; }, []);

  const beat = useSharedValue(1);
  useEffect(() => { beat.value = on && !reduce ? withRepeat(withTiming(1.14, { duration: 600 }), -1, true) : withTiming(1, { duration: 150 }); }, [on, reduce, beat]);
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));

  if (!canListen) return null;
  const press = () => {
    if (on) { session.current?.stop(); return; }
    onStart?.();
    setOn(true);
    session.current = listen({
      onText: (heard) => { if (alive.current) latest.current.onText(heard); },
      onEnd: (problem) => {
        session.current = null;
        if (!alive.current) return;
        setOn(false);
        latest.current.onStop?.();
        if (problem) useUI.getState().showToast({ message: SAY[problem] });
      },
    });
  };
  return (
    <Bouncy accessibilityRole="button" accessibilityLabel={on ? 'Stop listening' : label} aria-pressed={on} onPress={press}
      style={[styles.btn, { width: size, height: size, borderRadius: round(size), borderColor: c.edge, backgroundColor: on ? c.danger : c.card }, style]}>
      <Animated.View style={pulse}><Mic size={20} color={on ? (c.mode === 'dark' ? '#111111' : '#FFFFFF') : c.ink} /></Animated.View>
    </Bouncy>
  );
}

const styles = themed({
  btn: { borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
});
