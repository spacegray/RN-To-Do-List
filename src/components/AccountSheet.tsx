import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View, type HostInstance, type TextInputInstance } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bouncy } from './Bouncy';
import { Close, Download, GitHub, GoogleG, LogOut, Mail, Pencil, Trash } from './Icons';
import { accountCounts, cancelDeletion, downloadData, erasedOn, leaveAccount, requestDeletion, startDemo } from '../store/account';
import { useNow } from '../lib/useNow';
import { googleClientId, renderGoogleButton } from '../lib/googleSignIn';
import { openLegal } from '../lib/legal';
import { useEscape } from '../lib/useEscape';
import { useVisibleArea } from '../lib/useVisibleArea';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke, type } from '../theme/tokens';
import { themed } from '../theme/styles';
import { useAuth } from '../store/auth';
import { resolveConflict, syncNow, takeOver, useSync, type SyncStatus } from '../store/sync';
import { selectLanding, useUI } from '../store/ui';
import { cleanCode, initials, isEmail, providerName } from '../lib/authText';

const CODE = 6;
const RESEND_AFTER = 60_000;
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

/** Initials in a lime circle: the toolbar's account button when signed in, and the account sheet's header. */
export function Avatar({ size = 40, dot = false }: { size?: number; dot?: boolean }) {
  const c = useTheme();
  const profile = useAuth((s) => s.profile);
  const email = useAuth((s) => s.session?.user.email);
  const meta = useAuth((s) => s.session?.user.user_metadata) as { avatar_url?: string; picture?: string } | undefined;
  const status = useSync((s) => s.status);
  // a Google or GitHub photo when there is one; initials otherwise, or if the photo fails to load
  const photo = profile?.avatar_url || meta?.avatar_url || meta?.picture || null;
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, borderColor: c.edge, backgroundColor: c.lime }]}>
      {photo && broken !== photo ? (
        <Image source={{ uri: photo }} onError={() => setBroken(photo)} accessibilityIgnoresInvertColors
          style={{ width: size - 4, height: size - 4, borderRadius: (size - 4) / 2 }} />
      ) : (
        <Text style={[styles.avatarText, { color: c.onLime, fontSize: size * 0.36 }]}>{initials(profile?.display_name, email)}</Text>
      )}
      {dot ? <View style={[styles.dot, { borderColor: c.edge, backgroundColor: DOT[status] }]} aria-hidden /> : null}
    </View>
  );
}

const DOT: Record<SyncStatus, string> = { idle: '#2BB673', syncing: '#F2B233', pending: '#F2B233', offline: '#B4B2A9', error: '#D93A33' };

function ago(at: number | null, now: number) {
  if (!at) return 'Not synced yet';
  const s = Math.round((now - at) / 1000);
  if (s < 45) return 'Synced just now';
  const m = Math.round(s / 60);
  return m < 60 ? `Synced ${m} min ago` : `Synced at ${new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

/** The account sheet's sync line: what's happening, and a retry when it failed. */
function SyncLine() {
  const c = useTheme();
  const status = useSync((s) => s.status);
  const last = useSync((s) => s.lastSyncedAt);
  const [now, setNow] = useState(last ?? 0);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  const text = status === 'syncing' || status === 'pending' ? 'Syncing…'
    : status === 'offline' ? "Offline. Changes will sync when you're back."
    : status === 'error' ? "Couldn't sync"
    : ago(last, Math.max(now, last ?? 0));
  const bad = status === 'error';
  return (
    <View style={[styles.note, styles.syncRow, { borderColor: bad ? c.danger : c.muted }]} accessibilityLiveRegion="polite">
      <View style={[styles.syncDot, { borderColor: c.edge, backgroundColor: DOT[status] }]} aria-hidden />
      <Text style={[styles.small, { color: bad ? c.danger : c.ink, flex: 1 }]}>{text}</Text>
      {bad || status === 'offline' ? (
        <Bouncy accessibilityRole="button" hitSlop={8} onPress={() => { void syncNow(); }}>
          <Text style={[styles.small, styles.underline, { color: bad ? c.danger : c.ink }]}>Try again</Text>
        </Bouncy>
      ) : null}
    </View>
  );
}

const many = (k: number, w: string) => `${k} ${w}${k === 1 ? '' : 's'}`;

/** Signed in after writing things in the demo: bring them along, or not. */
function DemoThings({ counts }: { counts: { lists: number; tasks: number; notes: number } }) {
  const c = useTheme();
  const parts = [counts.lists && many(counts.lists, 'list'), counts.tasks && many(counts.tasks, 'task'), counts.notes && many(counts.notes, 'note')].filter(Boolean) as string[];
  const them = counts.lists + counts.tasks + counts.notes === 1 ? 'it' : 'them';
  const what = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return (
    <>
      <Text style={[type.title, styles.clearOfClose, { color: c.ink }]} accessibilityRole="header">Keep what you wrote in the demo?</Text>
      <Text style={[styles.sub, { color: c.muted }]}>You made {what} before signing in. Add {them} to your account, or start with a clean page.</Text>
      <Bouncy accessibilityRole="button" onPress={() => resolveConflict('add')} style={[styles.primary, { borderColor: c.edge, backgroundColor: c.lime }]}>
        <Text style={[styles.primaryText, { color: c.onLime }]}>Add {them} to my account</Text>
      </Bouncy>
      <Bouncy accessibilityRole="button" onPress={() => resolveConflict('leave')} style={[styles.primary, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Text style={[styles.primaryText, { color: c.ink }]}>Leave {them} out</Text>
      </Bouncy>
    </>
  );
}

/** Changes on this device never reached their account, and going on would erase them. */
function Unsaved({ count, why }: { count: number; why: 'signout' | 'demo' | 'other' }) {
  const c = useTheme();
  const busy = useAuth((s) => s.busy);
  const them = count === 1 ? 'it' : 'them';
  const close = () => { useSync.setState({ unsaved: null }); useAuth.setState({ sheet: 'closed' }); };
  const text = why === 'signout'
    ? `${many(count, 'change')} couldn\u2019t be saved to your account. Signing out clears this device, so you would lose ${them}.`
    : `The last account used here left ${many(count, 'change')} that never finished saving. Only that account can keep ${them}, by signing in again.`;
  const [safe, erase] = why === 'signout' ? ['Try saving again', 'Sign out anyway'] : why === 'demo' ? ['Go back', `Erase ${them} and try the demo`] : ['Sign out, keep them safe', `Erase ${them} and continue`];
  const onSafe = () => {
    if (why === 'signout') void leaveAccount();
    else if (why === 'demo') close();
    else void leaveAccount(true); // not this account's to clear, so they stay for their owner
  };
  const onErase = () => {
    if (why === 'signout') void leaveAccount(true);
    else if (why === 'demo') { if (startDemo(true)) useAuth.setState({ sheet: 'closed' }); }
    else takeOver();
  };
  return (
    <>
      <Text style={[type.title, styles.clearOfClose, { color: c.ink }]} accessibilityRole="header">Some changes aren{'\u2019'}t saved yet</Text>
      <Text style={[styles.sub, { color: c.muted }]}>{text}</Text>
      <Bouncy accessibilityRole="button" aria-disabled={busy} onPress={() => { if (!busy) onSafe(); }} style={[styles.primary, { borderColor: c.edge, backgroundColor: c.lime }]}>
        <Text style={[styles.primaryText, { color: c.onLime }]}>{busy ? 'Saving…' : safe}</Text>
      </Bouncy>
      <Bouncy accessibilityRole="button" aria-disabled={busy} onPress={() => { if (!busy) onErase(); }} style={[styles.primary, { borderColor: c.danger, backgroundColor: c.card }]}>
        <Text style={[styles.primaryText, { color: c.danger }]}>{erase}</Text>
      </Bouncy>
    </>
  );
}

/**
 * Web: Google's own button, so Google's screen names the app's own site instead of the Supabase project address. If Google's
 * script can't load (blocked or offline), a note points to email sign-in instead.
 */
export function GoogleButton({ dark, square = false }: { dark?: boolean; square?: boolean }) {
  const c = useTheme();
  const onDark = dark ?? c.mode === 'dark';
  const host = useRef<HostInstance>(null);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = host.current as unknown as HTMLElement | null;
    if (!el || !width) return;
    let live = true;
    void renderGoogleButton(el, {
      width, dark: onDark, square,
      onToken: (token, nonce) => { void useAuth.getState().signInWithGoogleToken(token, nonce); },
    }).then((ok) => { if (live && !ok) setFailed(true); });
    return () => { live = false; };
  }, [width, onDark, square]);
  if (failed) {
    // Google's script was blocked or offline; the old redirect sign-in is switched off, so point to email instead
    return (
      <View style={[styles.googleNote, { borderColor: c.muted, backgroundColor: c.card }]} accessibilityLiveRegion="polite">
        <GoogleG size={16} />
        <Text style={[styles.small, { color: c.muted, flex: 1 }]}>Google sign-in couldn{"\u2019"}t load. Use your email instead.</Text>
      </View>
    );
  }
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[styles.googleWrap, square && { marginBottom: 0 }]}>
      <View ref={host} style={styles.googleHost} />
    </View>
  );
}

function SignIn() {
  const c = useTheme();
  const landing = useUI(selectLanding);
  const { sendCode, busy, error, closeSheet, providers, loadProviders, signInWith } = useAuth();
  const [email, setEmail] = useState(useAuth.getState().email);
  useEffect(() => { void loadProviders(); }, [loadProviders]);
  const [touched, setTouched] = useState(false);
  const valid = isEmail(email);
  const submit = () => { setTouched(true); if (valid && !busy) void sendCode(email); };

  return (
    <>
      <Text style={[type.title, { color: c.ink }]} accessibilityRole="header">{landing ? 'Sign in or make an account' : 'Take your lists anywhere'}</Text>
      <Text style={[styles.sub, { color: c.muted }]}>Sign in to save your tasks, notes and colours. No password needed.</Text>
      {error ? (
        <View style={[styles.alert, { borderColor: c.danger }]} accessibilityLiveRegion="polite">
          <Text style={[styles.small, { color: c.danger }]}>{error}</Text>
        </View>
      ) : null}
      {providers.map((p) => (p === 'google' && googleClientId && Platform.OS === 'web' ? <GoogleButton key={p} /> : (
        <Bouncy key={p} accessibilityRole="button" aria-disabled={busy} onPress={() => { void signInWith(p); }}
          style={[styles.primary, styles.provider, { borderColor: c.edge, backgroundColor: c.card }]}>
          {p === 'google' ? <GoogleG size={18} /> : <GitHub size={19} color={c.ink} />}
          <Text style={[styles.primaryText, { color: c.ink }]}>Continue with {providerName(p)}</Text>
        </Bouncy>
      )))}
      {providers.length ? (
        <View style={styles.or} aria-hidden>
          <View style={[styles.orLine, { backgroundColor: c.muted }]} />
          <Text style={[styles.small, { color: c.muted }]}>or</Text>
          <View style={[styles.orLine, { backgroundColor: c.muted }]} />
        </View>
      ) : null}
      <TextInput
        value={email}
        onChangeText={setEmail}
        onSubmitEditing={submit}
        placeholder="you@example.com"
        placeholderTextColor={c.muted}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        accessibilityLabel="Email address"
        autoFocus
        style={[styles.field, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, noOutline]}
      />
      {touched && !valid ? <Text style={[styles.msg, { color: c.danger }]} accessibilityLiveRegion="polite">Enter an email address like you@example.com.</Text> : null}
      <Bouncy accessibilityRole="button" aria-disabled={busy} onPress={submit} style={[styles.primary, { borderColor: c.edge, backgroundColor: c.lime }]}>
        <Mail size={18} color={c.onLime} />
        <Text style={[styles.primaryText, { color: c.onLime }]}>{busy ? 'Sending…' : 'Email me a sign-in link'}</Text>
      </Bouncy>
      <Bouncy accessibilityRole="button" onPress={closeSheet} hitSlop={8} style={styles.link}>
        <Text style={[styles.linkText, { color: c.ink }]}>{landing ? 'Back' : 'Keep using the demo'}</Text>
      </Bouncy>
      {landing ? null : (
        <Bouncy accessibilityRole="button" onPress={() => useAuth.setState({ sheet: 'export', error: '' })} hitSlop={8} style={[styles.link, { marginTop: 4 }]}>
          <Text style={[styles.small, { color: c.muted, textDecorationLine: 'underline' }]}>Download what{"\u2019"}s on this device</Text>
        </Bouncy>
      )}
      <Text style={[styles.fine, { color: c.muted }]}>
        By continuing you agree to the{' '}
        <Text accessibilityRole="link" onPress={() => openLegal('terms')} style={[styles.underline, { color: c.ink }]}>Terms</Text>
        {' '}and{' '}
        <Text accessibilityRole="link" onPress={() => openLegal('privacy')} style={[styles.underline, { color: c.ink }]}>Privacy Policy</Text>.
      </Text>
    </>
  );
}

function CodeStep() {
  const c = useTheme();
  const { email, sentAt, busy, error, verifyCode, sendCode, backToEmail } = useAuth();
  const [code, setCode] = useState('');
  const [now, setNow] = useState(sentAt ?? 0); // ticks every second below
  const input = useRef<TextInputInstance>(null);
  const wait = Math.max(0, RESEND_AFTER - (now - (sentAt ?? 0)));

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const change = (text: string) => {
    const next = cleanCode(text, CODE);
    setCode(next);
    if (next.length === CODE && !busy) void verifyCode(next).then((ok) => { if (!ok) setCode(''); });
  };
  const submit = () => { if (code.length === CODE && !busy) void verifyCode(code).then((ok) => { if (!ok) setCode(''); }); };

  return (
    <>
      <Text style={[type.title, { color: c.ink }]} accessibilityRole="header">Check your email</Text>
      <Text style={[styles.sub, { color: c.muted }]}>
        We sent a link and a code to <Text style={{ color: c.ink, fontFamily: font.bold }}>{email}</Text>. Open the link here, or type the code.
      </Text>
      <Pressable onPress={() => input.current?.focus()} accessible={false} style={styles.codeRow}>
        {Array.from({ length: CODE }, (_, i) => {
          const active = i === Math.min(code.length, CODE - 1);
          return (
            <View key={i} style={[styles.codeBox, { borderColor: c.edge, backgroundColor: c.card }, active && { borderColor: c.violet, borderWidth: 3 }]}>
              <Text style={[styles.codeDigit, { color: c.ink }]}>{code[i] ?? ''}</Text>
            </View>
          );
        })}
        <TextInput
          ref={input}
          value={code}
          onChangeText={change}
          onSubmitEditing={submit}
          keyboardType="number-pad"
          inputMode="numeric"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={CODE + 4}
          autoFocus
          caretHidden
          accessibilityLabel={`Sign-in code, ${CODE} digits`}
          style={[StyleSheet.absoluteFill, styles.codeInput, noOutline]}
        />
      </Pressable>
      {error ? <Text style={[styles.msg, { color: c.danger }]} accessibilityLiveRegion="polite">{error}</Text> : null}
      <Bouncy accessibilityRole="button" aria-disabled={busy || code.length < CODE} onPress={submit}
        style={[styles.primary, { borderColor: c.edge, backgroundColor: c.lime, opacity: code.length < CODE ? 0.6 : 1 }]}>
        <Text style={[styles.primaryText, { color: c.onLime }]}>{busy ? 'Checking…' : 'Sign in'}</Text>
      </Bouncy>
      <View style={styles.row}>
        {wait > 0 ? (
          <Text style={[styles.small, { color: c.muted }]}>Resend in 0:{String(Math.ceil(wait / 1000)).padStart(2, '0')}</Text>
        ) : (
          <Bouncy accessibilityRole="button" hitSlop={8} onPress={() => { setCode(''); void sendCode(email); }}>
            <Text style={[styles.small, styles.underline, { color: c.ink }]}>Send a new code</Text>
          </Bouncy>
        )}
        <Bouncy accessibilityRole="button" hitSlop={8} onPress={backToEmail}>
          <Text style={[styles.small, styles.underline, { color: c.ink }]}>Use a different email</Text>
        </Bouncy>
      </View>
    </>
  );
}

function Account() {
  const c = useTheme();
  const { profile, session, rename, busy, error } = useAuth();
  const saved = profile?.display_name ?? '';
  const [name, setName] = useState(saved);
  // the profile arrives (or changes) after the sheet opens: follow it
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) { setSeen(saved); setName(saved); }
  const nameRef = useRef<TextInputInstance>(null);
  const save = () => { if ((profile?.display_name ?? '') !== name.trim()) void rename(name); };

  return (
    <>
      <View style={styles.who}>
        <Avatar size={48} />
        <View style={{ flex: 1 }}>
          <View style={styles.nameRow}>
            <TextInput
              ref={nameRef}
              value={name}
              onChangeText={setName}
              onBlur={save}
              onSubmitEditing={save}
              placeholder="Add your name"
              placeholderTextColor={c.muted}
              maxLength={80}
              returnKeyType="done"
              accessibilityLabel="Your name"
              style={[styles.name, { color: c.ink }, noOutline]}
            />
            <Bouncy accessibilityRole="button" accessibilityLabel="Edit your name" hitSlop={10} onPress={() => nameRef.current?.focus()}>
              <Pencil size={15} color={c.muted} />
            </Bouncy>
          </View>
          <Text style={[styles.small, { color: c.muted }]} numberOfLines={1}>
            {session?.user.email} · {providerName(session?.user.app_metadata?.provider as string | undefined)}
          </Text>
        </View>
      </View>
      {error ? <Text style={[styles.msg, { color: c.danger }]}>{error}</Text> : null}
      <SyncLine />
      <Bouncy accessibilityRole="button" aria-disabled={busy}
        onPress={() => { if (!busy) void leaveAccount(); }}
        style={[styles.primary, { borderColor: c.edge, backgroundColor: c.card }]}>
        <LogOut size={18} color={c.ink} />
        <Text style={[styles.primaryText, { color: c.ink }]}>{busy ? 'Signing out…' : 'Sign out'}</Text>
      </Bouncy>
      <Text style={[styles.small, { color: c.muted, marginTop: 10 }]}>Signing out clears this device. Everything stays in your account.</Text>
      <YourData />
      <Text style={[styles.fine, { color: c.muted }]}>
        <Text accessibilityRole="link" onPress={() => openLegal('privacy')} style={[styles.underline, { color: c.ink }]}>Privacy</Text>
        {'  ·  '}
        <Text accessibilityRole="link" onPress={() => openLegal('terms')} style={[styles.underline, { color: c.ink }]}>Terms</Text>
      </Text>
    </>
  );
}

/** "Your data" on the account sheet: download, and delete the account. */
function YourData() {
  const c = useTheme();
  const open = (sheet: 'export' | 'delete') => useAuth.setState({ sheet, error: '' });
  return (
    <>
      <Text style={[type.label, { color: c.muted, marginTop: 18, marginBottom: 6 }]}>Your data</Text>
      <Bouncy accessibilityRole="button" onPress={() => open('export')} scaleTo={0.98} style={[styles.dataRow, { borderColor: c.edge }]}>
        <Download size={18} color={c.ink} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.dataTitle, { color: c.ink }]}>Download my data</Text>
          <Text style={[styles.dataSub, { color: c.muted }]}>Lists, tasks, notes and settings, as a file</Text>
        </View>
      </Bouncy>
      <Bouncy accessibilityRole="button" onPress={() => open('delete')} scaleTo={0.98} style={[styles.dataRow, { borderColor: c.danger }]}>
        <Trash size={18} color={c.danger} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.dataTitle, { color: c.danger }]}>Delete account</Text>
          <Text style={[styles.dataSub, { color: c.danger }]}>Erases everything in your account after 7 days</Text>
        </View>
      </Bouncy>
    </>
  );
}

/** Pick a format and download. */
function ExportStep() {
  const c = useTheme();
  const signedIn = useAuth((s) => !!s.session);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const formats = [
    { f: 'md' as const, title: 'Markdown · .md', sub: 'Readable checklists and notes' },
    { f: 'csv' as const, title: 'CSV · .csv', sub: 'Tasks as a spreadsheet' },
    { f: 'json' as const, title: 'JSON · .json', sub: 'Everything, in a standard format for other apps' },
  ];
  const go = async (f: 'md' | 'csv' | 'json') => {
    setBusy(f); setError('');
    try {
      await downloadData(f);
    } catch {
      setError("Couldn't get your data. Check your connection and try again.");
    }
    setBusy(null);
  };
  return (
    <>
      <Text style={[type.title, { color: c.ink }]} accessibilityRole="header">Download your data</Text>
      <Text style={[styles.sub, { color: c.muted }]}>{signedIn ? 'Everything in your account, from every device.' : 'Everything on this device.'}</Text>
      {formats.map(({ f, title, sub }, i) => (
        <Bouncy key={f} accessibilityRole="button" aria-disabled={!!busy} onPress={() => { if (!busy) void go(f); }} scaleTo={0.98}
          style={[styles.dataRow, { borderColor: c.edge, backgroundColor: i === 0 ? c.lime : c.card }]}>
          <Download size={18} color={i === 0 ? c.onLime : c.ink} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.dataTitle, { color: i === 0 ? c.onLime : c.ink }]}>{busy === f ? 'Preparing…' : title}</Text>
            <Text style={[styles.dataSub, { color: i === 0 ? c.onLime : c.muted }]}>{sub}</Text>
          </View>
        </Bouncy>
      ))}
      {error ? <Text style={[styles.msg, { color: c.danger }]} accessibilityLiveRegion="polite">{error}</Text> : null}
      <Bouncy accessibilityRole="button" onPress={() => useAuth.setState({ sheet: signedIn ? 'account' : 'signin' })} hitSlop={8} style={styles.link}>
        <Text style={[styles.linkText, { color: c.ink }]}>Back</Text>
      </Bouncy>
    </>
  );
}

/** Confirm deleting the account: type the email, then this device is signed out and emptied. */
function DeleteStep() {
  const c = useTheme();
  const email = useAuth((s) => s.session?.user.email ?? '');
  const error = useAuth((s) => s.error);
  // what's in the account (not just this device); null until loaded, or if it can't be read
  const [counts, setCounts] = useState<{ lists: number; tasks: number; notes: number } | null>(null);
  useEffect(() => { let live = true; void accountCounts().then((n) => { if (live) setCounts(n); }); return () => { live = false; }; }, []);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  // accounts without an email address (possible with some sign-in providers) type DELETE instead
  const word = email || 'DELETE';
  const ok = email ? typed.trim().toLowerCase() === email.toLowerCase() : typed.trim() === 'DELETE';
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
  const what = counts ? `its ${n(counts.lists, 'list')}, ${n(counts.tasks, 'task')} and ${n(counts.notes, 'note')}` : 'everything in it';
  const now = useNow();
  const when = new Date(now + 7 * 86_400_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const go = async () => { if (!ok || busy) return; setBusy(true); await requestDeletion(); setBusy(false); };
  return (
    <>
      <Text style={[type.title, { color: c.ink }]} accessibilityRole="header">Delete your account?</Text>
      <Text style={[styles.sub, { color: c.ink }]}>
        Your account and {what} will be erased after <Text style={styles.underline}>{when}</Text>. Sign back in before then to keep it.
      </Text>
      <Bouncy accessibilityRole="button" onPress={() => useAuth.setState({ sheet: 'export' })} hitSlop={6}>
        <Text style={[styles.dataTitle, { color: c.violet }]}>Download my data first</Text>
      </Bouncy>
      <Text style={[styles.small, { color: c.muted, marginTop: 10 }]}>This signs you out and clears this device.</Text>
      <Text style={[type.label, { color: c.muted, marginTop: 14, marginBottom: 6 }]}>{email ? 'Type your email to confirm' : 'Type DELETE to confirm'}</Text>
      <TextInput value={typed} onChangeText={setTyped} onSubmitEditing={() => { void go(); }} placeholder={word} placeholderTextColor={c.muted}
        autoCapitalize="none" autoCorrect={false} keyboardType={email ? 'email-address' : 'default'} accessibilityLabel={email ? 'Type your email to confirm' : 'Type DELETE to confirm'}
        style={[styles.field, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, noOutline]} />
      {error ? <Text style={[styles.msg, { color: c.danger }]}>{error}</Text> : null}
      <Bouncy accessibilityRole="button" aria-disabled={!ok || busy} onPress={() => { void go(); }}
        style={[styles.primary, { borderColor: ok ? c.danger : c.muted, backgroundColor: ok ? c.danger : c.cardAlt }]}>
        <Text style={[styles.primaryText, { color: ok ? '#FFFFFF' : c.muted }]}>{busy ? 'Scheduling…' : 'Delete in 7 days'}</Text>
      </Bouncy>
      <Bouncy accessibilityRole="button" onPress={() => useAuth.setState({ sheet: 'account', error: '' })} hitSlop={8} style={styles.link}>
        <Text style={[styles.linkText, { color: c.ink }]}>Keep my account</Text>
      </Bouncy>
    </>
  );
}

/** Signed back in during the grace period. */
function PendingStep() {
  const c = useTheme();
  const at = useAuth((s) => s.profile?.deletion_requested_at);
  const error = useAuth((s) => s.error);
  const [busy, setBusy] = useState(false);
  const now = useNow();
  const days = at ? Math.max(0, Math.ceil((Date.parse(at) + 7 * 86_400_000 - now) / 86_400_000)) : 7;
  return (
    <>
      <Text style={[type.title, { color: c.ink }]} accessibilityRole="header">Your account is set to be deleted</Text>
      <Text style={[styles.sub, { color: c.ink }]}>
        It will be erased after {at ? erasedOn(at) : 'a week'} (in {days} {days === 1 ? 'day' : 'days'}). Syncing is paused until you choose.
      </Text>
      {error ? <Text style={[styles.msg, { color: c.danger }]}>{error}</Text> : null}
      <Bouncy accessibilityRole="button" aria-disabled={busy} onPress={() => { setBusy(true); void cancelDeletion().finally(() => setBusy(false)); }}
        style={[styles.primary, { borderColor: c.edge, backgroundColor: c.lime }]}>
        <Text style={[styles.primaryText, { color: c.onLime }]}>{busy ? 'Keeping…' : 'Keep my account'}</Text>
      </Bouncy>
      <Bouncy accessibilityRole="button" onPress={() => useAuth.setState({ sheet: 'export' })} style={[styles.primary, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Download size={18} color={c.ink} />
        <Text style={[styles.primaryText, { color: c.ink }]}>Download my data</Text>
      </Bouncy>
      <Bouncy accessibilityRole="button" onPress={() => { void leaveAccount(true); }} hitSlop={8} style={styles.link}>
        <Text style={[styles.linkText, { color: c.danger }]}>Sign out, keep the deletion</Text>
      </Bouncy>
    </>
  );
}

function Sheet() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const sheet = useAuth((s) => s.sheet);
  const close = useAuth((s) => s.closeSheet);
  const conflict = useSync((s) => s.conflict);
  const unsaved = useSync((s) => s.unsaved);

  useEscape(close);
  const area = useVisibleArea(); // web: stay above the on-screen keyboard

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" accessibilityRole="button" />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.kav, area && { flex: 0, position: 'absolute', left: 0, right: 0, top: area.top, height: area.height }]} pointerEvents="box-none">
        <Animated.View
          entering={SlideInDown.springify().damping(20)}
          exiting={SlideOutDown.duration(220)}
          style={[styles.sheet, { backgroundColor: c.card, borderColor: c.edge, paddingBottom: Math.max(insets.bottom, 20) }]}
        >
          <View style={[styles.grabber, { backgroundColor: c.muted }]} />
          <Bouncy accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={close} style={[styles.close, { borderColor: c.edge }]}>
            <Close size={16} color={c.ink} />
          </Bouncy>
          {conflict && sheet === 'account' ? <DemoThings counts={conflict} />
            : unsaved && (sheet === 'unsaved' || unsaved.why === 'other') ? <Unsaved {...unsaved} />
            : sheet === 'signin' ? <SignIn />
            : sheet === 'code' ? <CodeStep />
            : sheet === 'export' ? <ExportStep />
            : sheet === 'delete' ? <DeleteStep />
            : sheet === 'pending' ? <PendingStep />
            : <Account />}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Rendered once at the app root, above the tab bar. */
export function AccountSheetHost() {
  const sheet = useAuth((s) => s.sheet);
  return sheet === 'closed' ? null : <Sheet />;
}

const styles = themed({
  kav: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', borderWidth: stroke, borderBottomWidth: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 22, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, opacity: 0.5, marginBottom: 14 },
  close: { position: 'absolute', top: 16, right: 16, width: 36, height: 36, borderRadius: 18, borderWidth: stroke, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  clearOfClose: { paddingRight: 40 },
  sub: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 16, paddingRight: 30 },
  field: { height: 50, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 18, fontFamily: font.medium, fontSize: 16 },
  msg: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, marginTop: 8 },
  primary: { minHeight: 50, marginTop: 12, borderWidth: stroke, borderRadius: radius.pill, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  primaryText: { fontFamily: font.bold, fontSize: 15 },
  link: { alignSelf: 'center', marginTop: 14, paddingVertical: 4 },
  linkText: { fontFamily: font.bold, fontSize: 14, textDecorationLine: 'underline' },
  codeRow: { flexDirection: 'row', gap: 8, justifyContent: 'center', marginBottom: 4 },
  codeBox: { width: 44, height: 54, borderWidth: stroke, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  codeDigit: { fontFamily: font.black, fontSize: 24 },
  codeInput: { opacity: 0.02, color: 'transparent', fontSize: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  small: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  dataRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: stroke, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, marginBottom: 8 },
  dataTitle: { fontFamily: font.bold, fontSize: 15 },
  dataSub: { fontFamily: font.medium, fontSize: 12, marginTop: 1 },
  fine: { fontFamily: font.medium, fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 10 },
  underline: { textDecorationLine: 'underline', fontFamily: font.bold },
  who: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingRight: 40 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontFamily: font.black, fontSize: 18, paddingVertical: 2 },
  note: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, padding: 12, marginTop: 16, marginBottom: 2 },
  avatar: { borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  provider: { marginTop: 0, marginBottom: 8 },
  googleWrap: { marginBottom: 8, minHeight: 44, alignItems: 'center' },
  googleHost: { minHeight: 44 },
  googleNote: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, padding: 12, marginBottom: 8 },
  alert: { borderWidth: 1.5, borderRadius: 12, padding: 10, marginBottom: 12 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, marginBottom: 12 },
  orLine: { flex: 1, height: 1.5, opacity: 0.4 },
  dot: { position: 'absolute', right: -3, bottom: -3, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  syncRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  syncDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  avatarText: { fontFamily: font.black },
});
