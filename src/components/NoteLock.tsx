import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, type TextInputInstance } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Bouncy } from './Bouncy';
import { Lock } from './Icons';
import { SheetFrame } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke, type, PHONE } from '../theme/tokens';
import { hardShadow, liftRoom, themed } from '../theme/styles';
import { cleanCode, MIN_PASSWORD } from '../lib/noteLock';
import { saveFile } from '../lib/saveFile';
import { finishReset, lockNote, lockNow, passwordFor, prepare, prepareReset, unlock, useVault } from '../store/vault';
import { tell } from '../store/exporting';
import { useNotes } from '../store/notes';
import { useUI } from '../store/ui';

/*
 * The screens for locked notes: choose a password, save the recovery code, unlock, and use the code when the password is
 * forgotten. What's typed here stays in these components and is never saved.
 */

const WRONG = "That password didn't work. Try again.";
const FAILED = 'Something went wrong. Try again.';
type Made = Awaited<ReturnType<typeof prepare>>;

function Field({ label, value, onChange, secret, fresh, onSubmit, focus, ...rest }: {
  label: string; value: string; onChange: (v: string) => void; secret?: boolean; /** a password being chosen, not entered */ fresh?: boolean;
  onSubmit?: () => void; focus?: boolean; placeholder?: string;
}) {
  const c = useTheme();
  const [see, setSee] = useState(false);
  const input = useRef<TextInputInstance>(null);
  // the panel slides in hidden, and something hidden can't take focus: keep trying for about a second
  useEffect(() => {
    if (!focus) return;
    let tries = 0;
    const t = setInterval(() => {
      input.current?.focus();
      const there = process.env.EXPO_OS === 'web' ? document.activeElement === (input.current as unknown as Element | null) : input.current?.isFocused();
      if (there || ++tries > 30) clearInterval(t);
    }, 50);
    return () => clearInterval(t);
  }, [focus]);
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: c.ink }]}>{label}</Text>
      <View style={[styles.box, { borderColor: c.edge, backgroundColor: c.card }]}>
        <TextInput
          ref={input}
          value={value}
          onChangeText={onChange}
          onSubmitEditing={onSubmit}
          submitBehavior="submit"
          secureTextEntry={secret && !see}
          autoCapitalize={secret ? 'none' : 'characters'}
          autoCorrect={false}
          spellCheck={false}
          autoComplete={secret ? (fresh ? 'new-password' : 'current-password') : 'off'}
          textContentType={secret ? (fresh ? 'newPassword' : 'password') : 'none'}
          accessibilityLabel={label}
          placeholderTextColor={c.muted}
          style={[styles.input, { color: c.ink }, !secret && styles.codeInput, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
          {...rest}
        />
        {secret ? (
          <Pressable onPress={() => setSee(!see)} accessibilityRole="button" accessibilityLabel={`${see ? 'Hide' : 'Show'} ${label.toLowerCase()}`} style={styles.see}>
            <Text style={[styles.seeText, { color: c.violet }]}>{see ? 'Hide' : 'Show'}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Go({ label, busy, off, onPress }: { label: string; busy?: string | false; off?: boolean; onPress: () => void }) {
  const c = useTheme();
  const quiet = off || !!busy;
  return (
    <Bouncy accessibilityRole="button" aria-disabled={quiet} onPress={() => { if (!quiet) onPress(); }}
      style={[styles.go, { borderColor: quiet ? c.muted : c.edge, backgroundColor: quiet ? c.cardAlt : c.lime }]}>
      <Text style={[styles.goText, { color: quiet ? c.muted : c.onLime }]}>{busy || label}</Text>
    </Bouncy>
  );
}
function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useTheme();
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}><Text style={[styles.label, { color: c.violet }]}>{label}</Text></Pressable>;
}
const Problem = ({ text }: { text: string }) => {
  const c = useTheme();
  return <View accessibilityLiveRegion="polite">{text ? <Text style={[styles.label, { color: c.danger, marginBottom: 12 }]}>{text}</Text> : null}</View>;
};
const Say = ({ children, center }: { children: ReactNode; center?: boolean }) => {
  const c = useTheme();
  return <Text style={[styles.say, { color: c.muted }, center && styles.center]}>{children}</Text>;
};

const problemWith = (a: string, b: string) =>
  a.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : a !== b ? "The passwords don't match." : '';

/** The recovery code, shown once. The button works after the box is ticked. */
function CodeStep({ code, again, action, busy, onDone }: { code: string; /** replaces an older code */ again?: boolean; action: string; busy: string | false; onDone: () => void }) {
  const c = useTheme();
  const [kept, setKept] = useState(false);
  const [said, setSaid] = useState('');
  const copy = async () => {
    const ok = await Clipboard.setStringAsync(code).catch(() => false);
    setSaid(ok ? 'Copied. Paste it somewhere safe.' : "Couldn't copy. Write it down or save the file.");
  };
  const save = async () => {
    const name = 'plan-and-figure-recovery-code.txt';
    const text = `Plan & Figure: recovery code for locked notes\n\n${code}\n\nUse it if you forget your notes password. Keep it somewhere safe: anyone who has it and can open your account can read your locked notes.\nIt replaces any code saved earlier.\n`;
    try { tell(name, await saveFile(name, 'text/plain', text)); } catch { setSaid("Couldn't save the file. Copy the code instead."); }
  };
  const small = (label: string, run: () => Promise<void>) => (
    <Bouncy accessibilityRole="button" accessibilityLabel={`${label} the recovery code`} onPress={() => void run()} style={[styles.half, { borderColor: c.edge, backgroundColor: c.card }]}>
      <Text style={[styles.label, { color: c.ink }]}>{label}</Text>
    </Bouncy>
  );
  return (<>
    <Say>{again ? "It's the only way back in if you forget your password. Your old code will stop working." : "It's the only way back in if you forget your password. We can't reset it for you, and we won't show this code again."}</Say>
    <View style={[styles.code, { borderColor: c.edge, backgroundColor: c.paper }]}>
      <Text selectable accessibilityLabel={`Recovery code: ${[...code].join(' ')}`} style={[styles.codeText, { color: c.ink }]}>{code.slice(0, 14)}{'\n'}{code.slice(15)}</Text>
    </View>
    <View style={styles.halves}>{small('Copy', copy)}{small('Save file', save)}</View>
    <View accessibilityLiveRegion="polite">{said ? <Text style={[styles.say, { color: c.muted, marginTop: 10, marginBottom: 0 }]}>{said}</Text> : null}</View>
    <Bouncy accessibilityRole="checkbox" aria-checked={kept} scaleTo={0.98} onPress={() => setKept(!kept)} style={styles.check}>
      <View style={[styles.tick, { borderColor: c.edge, backgroundColor: kept ? c.violet : c.card }]}>{kept ? <Text style={[styles.tickText, { color: c.onViolet }]}>✓</Text> : null}</View>
      <Text style={[styles.label, { color: c.ink, flex: 1 }]}>{"I've saved it somewhere safe"}</Text>
    </Bouncy>
    <Go label={action} off={!kept} busy={busy} onPress={onDone} />
  </>);
}

/** Forgot the password: the recovery code and a new password, then a fresh code. */
function Recover({ id, onBack, onDone, action }: { id: string; onBack: () => void; onDone: () => void; action: string }) {
  const [code, setCode] = useState('');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Made | null>(null);
  const next = async () => {
    if (busy) return;
    const wrong = !cleanCode(code) ? 'The code is 24 letters and numbers. Check that none are missing.' : problemWith(a, b);
    setError(wrong);
    if (wrong) return;
    setBusy(true);
    try {
      const r = await prepareReset(id, code, a);
      if (r) setMade(r); else setError("That code didn't work. If you've been given a newer one, use that.");
    } catch { setError(FAILED); }
    setBusy(false);
  };
  const finish = async () => {
    setBusy(true);
    try { await finishReset(id, made!); onDone(); } catch { setError(FAILED); setBusy(false); }
  };
  const c = useTheme();
  if (made) return (<>
    <Text accessibilityRole="header" style={[type.title, styles.head, { color: c.ink }]}>Save your new recovery code</Text>
    <CodeStep code={made.code} again action={action} busy={busy && 'Saving…'} onDone={() => void finish()} />
    <Problem text={error} />
  </>);
  return (<>
    <Text accessibilityRole="header" style={[type.title, styles.head, { color: c.ink }]}>Use your recovery code</Text>
    <Say>Then choose a new password. Your notes stay as they are.</Say>
    <Field label="Recovery code" value={code} onChange={setCode} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" />
    <Field label="New password" secret fresh value={a} onChange={setA} />
    <Field label="Type it again" secret fresh value={b} onChange={setB} onSubmit={() => void next()} />
    <Problem text={error} />
    <Go label="Next" busy={busy && 'Checking…'} onPress={() => void next()} />
    <TextLink label="Back" onPress={onBack} />
  </>);
}

/** Shown in place of a locked note's text. */
export function LockedPanel({ id, title }: { id: string; title: string }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const go = async () => {
    if (busy || !password) return;
    setBusy(true); setError('');
    // when it works, the note takes this panel's place
    try { if (!(await unlock(password, id))) setError(WRONG); } catch { setError(FAILED); }
    setBusy(false);
  };
  return (
    <ScrollView style={[{ flex: 1 }, liftRoom.out]} contentContainerStyle={[styles.panel, { paddingHorizontal: 5 }]} keyboardShouldPersistTaps="handled">
      {forgot ? <Recover id={id} onBack={() => setForgot(false)} onDone={() => {}} action="Open my note" /> : (<>
        <View style={[styles.key, { borderColor: c.edge, backgroundColor: c.soft, boxShadow: hardShadow(4, c.edge) }]}><Lock size={36} color={c.onSoft} /></View>
        <Text accessibilityRole="header" style={[type.title, styles.center, { color: c.ink, marginBottom: 4 }]}>{title.trim() || 'This note'} is locked</Text>
        <Say center>Enter your notes password to read it.</Say>
        {/* phones: the keyboard waits for a tap */}
        <Field label="Password" secret value={password} onChange={setPassword} onSubmit={() => void go()} focus={width >= PHONE} />
        <Problem text={error} />
        <Go label="Unlock" busy={busy && 'Unlocking…'} off={!password} onPress={() => void go()} />
        <TextLink label="Forgot password?" onPress={() => setForgot(true)} />
      </>)}
    </ScrollView>
  );
}

/** Locking a note when there's no password yet, or it has to be entered first. */
function LockSheet({ id }: { id: string }) {
  const { width } = useWindowDimensions();
  // decided once: making the password partway through mustn't switch the sheet
  const [first] = useState(() => passwordFor(useNotes.getState().notes, []) === 'none');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Made | null>(null);
  const [forgot, setForgot] = useState(false);
  const close = () => useVault.setState({ locking: null });
  const act = async (run: () => Promise<string | void>) => {
    if (busy) return;
    setBusy(true); setError('');
    try { setError((await run()) ?? ''); } catch { setError(FAILED); }
    setBusy(false);
  };
  const next = () => {
    const wrong = problemWith(a, b);
    if (wrong) setError(wrong); else void act(async () => { setMade(await prepare(a)); });
  };
  const lock = (with_?: Made) => act(async () => { if (!(await lockAndClose(id, with_))) return FAILED; });
  const enter = () => { if (a) void act(async () => { if (!(await unlock(a))) return WRONG; if (!(await lockAndClose(id))) return FAILED; }); };
  // any locked note carries the key the code opens
  const other = useNotes((s) => s.notes.find((n) => n.locked)?.id);

  if (made) return (
    <SheetFrame title="Save your recovery code" onClose={close}>
      <CodeStep code={made.code} action="Lock this note" busy={busy && 'Locking…'} onDone={() => void lock(made)} />
      <Problem text={error} />
    </SheetFrame>
  );
  if (forgot && other) return <SheetFrame title="Forgot your password" onClose={close}><Recover id={other} onBack={() => setForgot(false)} onDone={() => void lock()} action="Lock this note" /></SheetFrame>;
  return (
    <SheetFrame title={first ? 'Choose a password for locked notes' : 'Enter your notes password'} onClose={close}>
      <Say>{first ? "You'll use the same one for every note you lock." : 'Then this note is locked with the same password as your others.'}</Say>
      <Field label="Password" secret fresh={first} value={a} onChange={setA} onSubmit={first ? undefined : enter} focus={width >= PHONE} />
      {first ? <Field label="Type it again" secret fresh value={b} onChange={setB} onSubmit={next} /> : null}
      <Problem text={error} />
      <Go label={first ? 'Next' : 'Lock this note'} busy={busy && 'One moment…'} onPress={first ? next : enter} />
      {first ? null : <TextLink label="Forgot password?" onPress={() => { setError(''); setForgot(true); }} />}
    </SheetFrame>
  );
}

/** Locks the note (and any others that are open) and goes back to the list. */
export async function lockAndClose(id: string, made?: Made): Promise<boolean> {
  if (!(await lockNote(id, made))) return false;
  useVault.setState({ locking: null });
  useNotes.getState().open(null);
  await lockNow(); // from here on it takes the password
  useUI.getState().showToast({ message: 'Note locked' });
  return true;
}

/** Rendered once at the app root, above the note editor. */
export function LockSheetHost() {
  const id = useVault((s) => s.locking);
  return id ? <LockSheet key={id} id={id} /> : null;
}

const styles = themed({
  panel: { width: '100%', maxWidth: 420, alignSelf: 'center', paddingTop: 20, paddingBottom: 20 },
  key: { width: 76, height: 76, borderRadius: radius.lg, borderWidth: stroke, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 18 },
  center: { textAlign: 'center' },
  head: { marginBottom: 6 },
  say: { fontFamily: font.medium, fontSize: 15, lineHeight: 21, marginBottom: 14 },
  field: { marginBottom: 12 },
  label: { fontFamily: font.bold, fontSize: 14, lineHeight: 19 },
  box: { flexDirection: 'row', alignItems: 'center', height: 50, borderWidth: stroke, borderRadius: radius.md, marginTop: 5 },
  input: { flex: 1, minWidth: 0, height: '100%', paddingHorizontal: 14, fontFamily: font.medium, fontSize: 17 },
  codeInput: { fontFamily: font.mono, fontSize: 16 },
  see: { height: '100%', minWidth: 60, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  seeText: { fontFamily: font.bold, fontSize: 14 },
  go: { minHeight: 52, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  goText: { fontFamily: font.black, fontSize: 17 },
  link: { minHeight: minTap, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  code: { borderWidth: stroke, borderStyle: 'dashed', borderRadius: radius.md, paddingVertical: 12, marginBottom: 12 },
  codeText: { fontFamily: font.monoBold, fontSize: 20, lineHeight: 32, textAlign: 'center', letterSpacing: 0.5 },
  halves: { flexDirection: 'row', gap: 8 },
  half: { flex: 1, minHeight: minTap, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: minTap, marginVertical: 8 },
  tick: { width: 26, height: 26, borderWidth: stroke, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  tickText: { fontFamily: font.black, fontSize: 16, lineHeight: 20 },
});
