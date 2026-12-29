import { useEffect, useRef, useState } from 'react';
import { Easing, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useUI } from '../store/ui';
import { useAuth } from '../store/auth';
import { useSync } from '../store/sync';
import { startDemo } from '../store/account';
import { isSupabaseConfigured } from '../lib/supabase';
import { googleClientId } from '../lib/googleSignIn';

/** Who is at the landing and how they get in. Both looks' landings share it. `out` runs 0 to 1 over `exit` ms while leaving. */
export function useWaysIn(exit: number) {
  const reduce = useReducedMotion();
  const close = useUI((s) => s.closeLanding);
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
  const welcome = returning && (signedIn || demo) ? (firstName ? `Welcome back, ${firstName}` : 'Welcome back') : null;
  const out = useSharedValue(0);
  const leaving = useRef(false);

  const leave = (tour: boolean) => {
    if (leaving.current) return;
    leaving.current = true;
    const done = () => {
      close();
      if (tour) useUI.setState({ tourWaiting: true });
    };
    out.value = withTiming(1, { duration: reduce ? 450 : exit, easing: Easing.inOut(Easing.cubic) }, (f) => { if (f) scheduleOnRN(done); });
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

  return { out, reduce, authReady, signedIn, demo, welcome, google: providers.includes('google') && !!googleClientId, enter, tryDemo };
}
