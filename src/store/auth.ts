import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { AuthError, Session } from '@supabase/supabase-js';
import { askAgain } from '../lib/askAgain';
import { googleClientId } from '../lib/googleSignIn';
import { supabase } from '../lib/supabase';
import { authErrorText, oauthReturnError, providerName, withoutAuthParams, type Provider } from '../lib/authText';
import type { Database } from '../lib/database.types';

/*
 * Sign-in state. Supabase keeps the session itself (in AsyncStorage / localStorage); this store mirrors it for the
 * UI and loads the user's profile. When Supabase isn't configured, everything stays signed out and the account
 * button doesn't appear.
 */

type Profile = Pick<Database['public']['Tables']['profiles']['Row'], 'id' | 'display_name' | 'avatar_url' | 'role' | 'deletion_requested_at'>;
/** 'export': pick a download format; 'delete': confirm deleting the account; 'pending': the account is set to be deleted;
    'unsaved': leaving would lose changes that never reached the account */
export type AuthSheet = 'closed' | 'signin' | 'code' | 'account' | 'export' | 'delete' | 'pending' | 'unsaved';

type AuthState = {
  /** true once the saved session has been read, so the toolbar doesn't flash "signed out" on load */
  ready: boolean;
  /** signed in, but the connection is down and the session couldn't be renewed yet: the device still works */
  resting: boolean;
  session: Session | null;
  profile: Profile | null;
  sheet: AuthSheet;
  /** the address the code was sent to */
  email: string;
  /** when the last email was sent, for the resend countdown */
  sentAt: number | null;
  busy: boolean;
  error: string;
  openAccount: () => void;
  closeSheet: () => void;
  backToEmail: () => void;
  /** sign-in providers switched on in Supabase (Google, GitHub); buttons only show for these */
  providers: Provider[];
  loadProviders: () => Promise<void>;
  signInWith: (provider: Provider) => Promise<void>;
  /** web: the ID token from Google's own button, checked by Supabase against the nonce */
  signInWithGoogleToken: (token: string, nonce: string) => Promise<void>;
  sendCode: (email: string) => Promise<boolean>;
  verifyCode: (code: string) => Promise<boolean>;
  rename: (name: string) => Promise<boolean>;
  signOut: () => Promise<void>;
};

const OAUTH_KEY = 'daypad.oauth';
/** Signed in: the sign-in steps close; anything the account opened meanwhile (a question about the device) stays. */
const signedInSheet = (sheet: AuthSheet): AuthSheet => (sheet === 'signin' || sheet === 'code' ? 'closed' : sheet);
const fail = (error: AuthError | { message?: string } | null) => ({ busy: false, error: authErrorText(error as AuthError) });

export const useAuth = create<AuthState>()((set, get) => ({
  ready: !supabase,
  resting: false,
  session: null,
  profile: null,
  sheet: 'closed',
  email: '',
  sentAt: null,
  busy: false,
  error: '',

  openAccount: () => set({
    sheet: get().session ? (get().profile?.deletion_requested_at ? 'pending' : 'account') : get().sentAt && get().email ? 'code' : 'signin',
    error: '',
  }),
  closeSheet: () => set({ sheet: 'closed', error: '' }),
  backToEmail: () => set({ sheet: 'signin', error: '', sentAt: null }),

  providers: [],
  loadProviders: async () => {
    // web only for now: phones need deep links to come back from Google or GitHub (phase 12)
    if (!supabase || Platform.OS !== 'web') return;
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    // no answer yet: this build has Google set up, so offer it now and let the answer correct it
    const soon = googleClientId && !get().providers.length ? setTimeout(() => set({ providers: ['google'] }), 1500) : undefined;
    try {
      const { external = {} } = await askAgain(async (signal) => {
        const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key ?? '' }, signal });
        if (!res.ok) throw new Error(`settings ${res.status}`);
        return (await res.json()) as { external?: Record<string, boolean> };
      });
      set({ providers: (['google', 'github'] as const).filter((p) => external[p]) });
    } catch { /* offline: email still works */ }
    clearTimeout(soon);
  },

  signInWith: async (provider) => {
    if (!supabase || typeof window === 'undefined') return;
    set({ busy: true, error: '' });
    try { window.sessionStorage.setItem(OAUTH_KEY, provider); } catch { /* private mode */ }
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } });
    if (error) set({ busy: false, error: `${providerName(provider)} sign-in didn't start. Try again, or use your email.` });
    // otherwise the browser is on its way to Google or GitHub
  },

  signInWithGoogleToken: async (token, nonce) => {
    if (!supabase) return;
    set({ busy: true, error: '' });
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce });
    if (error) { set({ busy: false, error: "Google sign-in didn't work. Try again, or use your email." }); return; }
    set((s) => ({ busy: false, sheet: signedInSheet(s.sheet) }));
  },

  sendCode: async (email) => {
    if (!supabase) return false;
    set({ busy: true, error: '' });
    const redirect = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true, emailRedirectTo: redirect },
    });
    if (error) { set(fail(error)); return false; }
    set({ busy: false, email: email.trim(), sentAt: Date.now(), sheet: 'code' });
    return true;
  },

  verifyCode: async (code) => {
    if (!supabase) return false;
    set({ busy: true, error: '' });
    const { error } = await supabase.auth.verifyOtp({ email: get().email, token: code, type: 'email' });
    if (error) { set(fail(error)); return false; }
    set((s) => ({ busy: false, sheet: signedInSheet(s.sheet), sentAt: null }));
    return true;
  },

  rename: async (name) => {
    const id = get().session?.user.id;
    if (!supabase || !id) return false;
    const display_name = name.trim().slice(0, 80) || null;
    const { error } = await supabase.from('profiles').update({ display_name }).eq('id', id);
    if (error) { set({ error: "Couldn't save your name. Try again." }); return false; }
    set((s) => ({ profile: s.profile ? { ...s.profile, display_name } : s.profile, error: '' }));
    return true;
  },

  signOut: async () => {
    if (!supabase) return;
    set({ busy: true });
    // 'local' signs out this device only; a dead connection shouldn't trap anyone signed in
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    set({ busy: false, session: null, resting: false, profile: null, sheet: 'closed', sentAt: null, email: '' });
  },
}));

async function loadProfile(userId: string) {
  if (!supabase) return;
  const { data } = await supabase.from('profiles').select('id, display_name, avatar_url, role, deletion_requested_at').eq('id', userId).maybeSingle();
  if (useAuth.getState().session?.user.id !== userId) return;
  useAuth.setState({ profile: data ?? null });
  // signed back in during the 7-day grace period: ask whether to keep the account
  if (data?.deletion_requested_at) useAuth.setState({ sheet: 'pending', error: '' });
}

/** True when the signed-in account is set to be deleted (sync pauses until the person chooses). */
// Read from the server every time (one tiny row): another device may have asked to delete the account since this one
// loaded the profile. When it has, this device learns about it and asks too.
export async function isDeletionPending(userId: string): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.from('profiles').select('deletion_requested_at').eq('id', userId).maybeSingle();
  if (error || useAuth.getState().session?.user.id !== userId) return false;
  const at = data?.deletion_requested_at ?? null;
  const st = useAuth.getState();
  if (st.profile && st.profile.deletion_requested_at !== at) useAuth.setState({ profile: { ...st.profile, deletion_requested_at: at } });
  if (at && (st.sheet === 'closed' || st.sheet === 'account')) useAuth.setState({ sheet: 'pending', error: '' });
  return !!at;
}

// follow Supabase's session: restored on load, signed in by link or code, refreshed, or signed out
if (supabase) {
  supabase.auth.onAuthStateChange((event, session) => {
    const prev = useAuth.getState().session;
    if (!session) {
      useAuth.setState({ session, profile: null });
      if (event !== 'INITIAL_SESSION') { useAuth.setState({ ready: true, resting: false }); return; }
      // Nothing on load can also mean the saved session has expired and the connection is down. It's still saved then.
      const { storageKey } = supabase!.auth as unknown as { storageKey: string };
      void AsyncStorage.getItem(storageKey).catch(() => null)
        .then((saved) => useAuth.setState((s) => ({ ready: true, resting: !!saved && !s.session })));
      return;
    }
    useAuth.setState({ session, ready: true, resting: false });
    if (prev?.user.id !== session.user.id || event === 'USER_UPDATED') {
      // outside the callback: Supabase warns against awaiting its own calls inside it
      setTimeout(() => { void loadProfile(session.user.id); }, 0);
    }
    if (event === 'SIGNED_IN' && !prev) {
      useAuth.setState({ sentAt: null, email: '', error: '' });
      useAuth.setState((s) => ({ sheet: signedInSheet(s.sheet) }));
    }
  });
}

// web: coming back from Google or GitHub with an error (cancelled, denied): say so in the sign-in sheet and tidy the address
if (supabase && Platform.OS === 'web' && typeof window !== 'undefined') {
  let provider: string | null = null;
  try { provider = window.sessionStorage.getItem(OAUTH_KEY); window.sessionStorage.removeItem(OAUTH_KEY); } catch { /* private mode */ }
  const message = oauthReturnError(window.location.search, window.location.hash, provider);
  if (message) {
    useAuth.setState({ sheet: 'signin', error: message });
    window.history.replaceState(null, '', withoutAuthParams(window.location.href));
  }
}
