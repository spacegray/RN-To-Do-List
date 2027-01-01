import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Bouncy } from './Bouncy';
import { SoundCheck } from './SoundCheck';
import { useEscape } from '../lib/useEscape';
import { Chevron, Close, Floppy, Palette, Trash } from './Icons';
import { faces, font, LEDGER_FILL, palette } from '../theme/tokens';
import { themed } from '../theme/styles';
import { useTheme } from '../theme/useTheme';
import { lum } from '../theme/accents';
import { HERO_CUSTOM_MAX, HERO_DEFAULT, selectFill, useUI, type HeroDir } from '../store/ui';
import { usePersistentState } from '../store/drafts';
import { ALERT_NAMES, soundSummary } from '../lib/soundNotes';
import { hasSounds, play, ring } from '../lib/sounds';

/* Site Themes: the same small panel on the landing and in the app. Style and light or dark on top, then sounds and
   colors in folding sections, one open at a time, so it never takes more than about half the screen's height. */

const INK = palette.ink;
const PAPER = '#FFFDF6';
const ease = Easing.bezier(0.22, 1, 0.36, 1);

/** what Ledger starts with */
const SADDLE = { name: 'Saddle', fill: LEDGER_FILL };

export const PRESETS: { name: string; fill: string[] }[] = [
  { name: 'Oat', fill: HERO_DEFAULT },
  { name: 'Orchid', fill: ['#F25AA6', '#D650C4', '#A14FE2', '#6B47F5'] },
  { name: 'Electric', fill: ['#E8308C', '#B02CC9', '#4B2BFF'] },
  { name: 'Blush', fill: ['#FDE3EF', '#F6C6E3', '#DDB8F2', '#BFB3FF'] },
  { name: 'Afterglow', fill: ['#FF8A5B', '#FF5E57', '#C93C9C', '#4B2BFF'] },
  { name: 'Lagoon', fill: ['#7FD6FF', '#4E8CFF', '#4B2BFF'] },
  { name: 'Citrus', fill: ['#D8F55B', '#8FE3C8', '#5AA8FF', '#4B2BFF'] },
  { name: 'Sunbeam', fill: ['#FFF1A6', '#FFD24D', '#FF9F5A', '#FF6B8B'] },
  { name: 'Midnight', fill: ['#1B1440', '#3B2A9E', '#8A2BB8'] },
  // softer neutrals and fall / winter contrasts
  { name: 'Bordeaux Sea', fill: ['#6D1A36', '#A23E5C', '#7FC8B4', '#C9F0E1'] },
  { name: 'Wine and Lime', fill: ['#5A1230', '#8E2449', '#C9E265'] },
  { name: 'Linen', fill: ['#FBF7F0', '#EFE4D6', '#D9CBBE', '#BFB3C9'] },
  { name: 'Juniper', fill: ['#1F3B3A', '#3E6E68', '#A9C9C1', '#E8F0EE'] },
  { name: 'Ember', fill: ['#7A2E1E', '#C1572E', '#E8A15A', '#F4D8A8'] },
];

const SWATCHES = [
  '#E8308C', '#F25AA6', '#FFB3D1', '#FDE3EF', '#B02CC9', '#DDB8F2',
  '#8A75FF', '#4B2BFF', '#2E3BFF', '#4E8CFF', '#7FD6FF', '#8FE3C8',
  '#D8F55B', '#FFF1A6', '#FFD24D', '#FF9F5A', '#FF5E57', '#1B1440',
  '#6D1A36', '#A23E5C', '#7FC8B4', '#F4ECDD', '#C9B49A', '#C1572E',
];

const DIRS: { key: HeroDir; label: string; arrow: string }[] = [
  { key: 'down', label: 'Down', arrow: '↓' },
  { key: 'diag', label: 'Diagonal', arrow: '↘' },
  { key: 'across', label: 'Across', arrow: '→' },
];

/** Gradient start/end points for each direction. */
export function heroPoints(dir: HeroDir) {
  if (dir === 'down') return { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } };
  if (dir === 'across') return { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } };
  return { start: { x: 0.2, y: 0 }, end: { x: 0.8, y: 1 } };
}

/** True when ink text reads better than white. Judged on the first two stops, which sit behind the title in every direction. */
export function isLightFill(fill: string[]) {
  return (lum(fill[0]) + lum(fill[1])) / 2 > 0.4;
}

const sameFill = (a: string[], b: string[]) => a.length === b.length && a.every((c, i) => c.toLowerCase() === b[i].toLowerCase());
const asStops = (f: string[]) => f as unknown as readonly [string, string, ...string[]];

/** The panel's measurements. */
const WIDTH = 288;
const PAD = 12;
const GAP = 8;
const INNER = WIDTH - 4 - PAD * 2;
const z = { dot: 26, trayH: 40, btn: 36, sw: (INNER - 7 * 6) / 8 };
const PILL_W = (INNER - 4 * 4) / 5; // five presets to a row

function Swatch({ fill, dir, w, h }: { fill: string[]; dir: HeroDir; w: number; h: number }) {
  return <LinearGradient colors={asStops(fill)} {...heroPoints(dir)} style={{ width: w, height: h, borderRadius: h / 2 }} />;
}

/* "Build your own" tray: an oval the color stops sit in. Once it holds two or more they slide together and
   the oval fades to their gradient; saving melts them into it completely (`melt` 0 → 1). */
function TrayDot({ i, n, merge, melt, children }: { i: number; n: number; merge: SharedValue<number>; melt: SharedValue<number>; children: React.ReactNode }) {
  const spread = z.dot * 1.2; // spacing before they slide together
  const snug = z.dot * 0.73; // overlapping, once merged
  const left = 6;
  const style = useAnimatedStyle(() => {
    const step = interpolate(merge.value, [0, 1], [spread, snug]);
    const home = i * step;
    const centre = ((n - 1) * step) / 2;
    return {
      opacity: 1 - melt.value,
      transform: [{ translateX: left + home + (centre - home) * melt.value }, { scale: 1 - 0.35 * melt.value }],
    };
  });
  return <Animated.View style={[styles.trayDot, { top: (z.trayH - 4 - z.dot) / 2, zIndex: 10 - i }, style]}>{children}</Animated.View>;
}

function Tray({ fill, slot, melt, onPick, onAdd }: { fill: string[]; slot: number; melt: SharedValue<number>; onPick: (i: number) => void; onAdd: () => void }) {
  const merge = useSharedValue(0);
  const n = fill.length;
  // re-run the slide whenever a stop is added or removed
  useEffect(() => {
    merge.value = withSequence(withTiming(0, { duration: 220, easing: ease }), withDelay(250, withTiming(n >= 2 ? 1 : 0, { duration: 900, easing: ease })));
  }, [n, merge]);
  const grad = useAnimatedStyle(() => ({ opacity: Math.max(merge.value * 0.9, melt.value) }));
  const dot = { width: z.dot, height: z.dot, borderRadius: z.dot / 2, borderWidth: 2 };
  const ring = `0px 0px 0px 2px ${PAPER}, 0px 0px 0px 4px ${INK}`;
  return (
    <View style={[styles.tray, { height: z.trayH, borderRadius: z.trayH / 2, flex: 1 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, grad]}>
        <LinearGradient colors={asStops(fill)} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {fill.map((c, i) => (
        <TrayDot key={i} i={i} n={n + (n < 4 ? 1 : 0)} merge={merge} melt={melt}>
          <Bouncy still accessibilityRole="button" aria-selected={i === slot} accessibilityLabel={`Color stop ${i + 1}, ${c}`} hitSlop={4} onPress={() => onPick(i)}
            style={[styles.holder, dot, { backgroundColor: c }, i === slot && { boxShadow: ring }]} />
        </TrayDot>
      ))}
      {n < 4 ? (
        <TrayDot i={n} n={n + 1} merge={merge} melt={melt}>
          <Bouncy still accessibilityRole="button" accessibilityLabel="Add a color stop" hitSlop={4} onPress={onAdd} style={[styles.holder, dot, styles.addHolder]}>
            <Text style={styles.addText}>+</Text>
          </Bouncy>
        </TrayDot>
      ) : null}
    </View>
  );
}

const FULL_MSG = 'Custom is full. Delete a mix there to make room';

/** A few choices side by side. */
function Pair<K extends string>({ label, value, options, onPick }: { label: string; value: K; options: readonly (readonly [K, string, string])[]; onPick: (k: K) => void }) {
  return (
    <View style={styles.pair} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map(([k, name, says]) => (
        <Bouncy key={k} accessibilityRole="radio" aria-checked={value === k} accessibilityLabel={says} onPress={() => onPick(k)} style={[styles.half, value === k && styles.dirOn]}>
          <Text style={[styles.halfText, value === k && { color: PAPER }]}>{name}</Text>
        </Bouncy>
      ))}
    </View>
  );
}

/** A section that folds. `aside` sits beside its name, and can hint at what's inside. */
function Fold({ name, open, onPress, aside, children }: { name: string; open: boolean; onPress: () => void; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={styles.fold}>
      <Pressable accessibilityRole="button" accessibilityLabel={name} aria-expanded={open} onPress={onPress} style={styles.foldHead}>
        <Text style={styles.foldName}>{name}</Text>
        {aside}
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}><Chevron size={14} color={INK} /></View>
      </Pressable>
      {open ? <Animated.View entering={FadeIn.duration(260)} style={{ paddingBottom: 10 }}>{children}</Animated.View> : null}
    </View>
  );
}

/** Sound effects on or off, and the sound reminders make. Picking one plays it. */
function Sounds() {
  const effects = useUI((s) => s.effects);
  const alert = useUI((s) => s.alertSound);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.soundName}>Sound effects</Text>
      <View style={styles.soundRow}>
        <Pair label="Sound effects" value={effects ? 'on' : 'off'} onPick={(k) => { useUI.setState({ effects: k === 'on' }); play('done'); }}
          options={[['on', 'On', 'Sound effects on'], ['off', 'Off', 'Sound effects off']] as const} />
      </View>
      <Text style={styles.soundName}>Reminder alert</Text>
      <View style={styles.soundRow}>
        <Pair label="Reminder alert" value={alert} onPick={(k) => { useUI.setState({ alertSound: k }); if (k !== 'off') ring(k); }}
          options={ALERT_NAMES.map((a) => [a.key, a.label, a.key === 'off' ? 'No reminder alert' : `${a.label} alert`] as const)} />
      </View>
      <SoundCheck ink={INK} muted="#5F5E66" on={palette.lime} />
      <Text style={[styles.hint, { marginBottom: 0 }]}>Alerts play while Plan & Figure is open. Saved on this device.</Text>
    </View>
  );
}

type Section = 'sounds' | 'presets' | 'custom' | 'build' | 'none';

/**
 * The Site Themes panel. On the landing it brings its own launcher (a labelled pill);
 * inside the app it is opened from the toolbar's Theme button instead (`launcher={false}`).
 * `fade` is an animated opacity for the launcher (the landing's entrance and exit).
 */
export function HeroPanel({ ink, top, fade, launcher = true }: { ink: string; top: number; fade?: ReturnType<typeof useAnimatedStyle>; launcher?: boolean }) {
  const { height: H } = useWindowDimensions();
  const mode = useTheme().mode;
  const fill = useUI(selectFill);
  const look = useUI((s) => s.look);
  const own = look === 'ledger'; // Ledger's colors, not the Playful landing's
  const start = own ? SADDLE : PRESETS[0];
  const presets = own ? [SADDLE, ...PRESETS] : PRESETS;
  const dir = useUI((s) => s.heroDir);
  const setHero = useUI((s) => s.setHero);
  const custom = useUI((s) => s.heroCustom);
  const saveCustom = useUI((s) => s.saveHeroCustom);
  const removeCustom = useUI((s) => s.removeHeroCustom);
  const [msg, setMsg] = useState<string | null>(null);
  const melt = useSharedValue(0);
  const saving = useRef(false);
  const open = useUI((s) => s.heroPanelOpen);
  const setOpen = useUI((s) => s.setHeroPanel);
  const seenTip = useUI((s) => s.seenColorTip);
  const reduce = useReducedMotion();
  const ring = useSharedValue(0);
  // saved between visits: which stop is being edited, and which section is open
  const [savedSlot, setSlot] = usePersistentState('hero.slot', 0);
  const slot = Math.min(savedSlot, fill.length - 1);
  const [section, setSection] = usePersistentState<Section>('themes.section', 'presets');
  const effects = useUI((s) => s.effects);
  const alert = useUI((s) => s.alertSound);
  const mission = useUI((s) => s.mission);
  const minimal = useUI((s) => s.minimal);
  const flip = (s: Section) => { setMsg(null); setSection(section === s ? 'none' : s); };
  const [draft, setDraft] = useState<string | null>(null); // hex being typed; null shows the stop's color
  const hex = draft ?? fill[slot];
  const [shown, setShown] = useState(open); // panel stays out of the page (and focus order) while closed
  if (open && !shown) setShown(true); // opened from outside (the app toolbar)

  const x = useSharedValue(1);

  const toggle = (next: boolean) => {
    if (next) setShown(true);
    setOpen(next);
  };
  useEscape(() => toggle(false), open);
  useEffect(() => {
    x.value = withTiming(open ? 0 : 1, { duration: 650, easing: ease }, (f) => { if (f && !open) scheduleOnRN(setShown, false); });
  }, [open, x]);
  // first visit: the Site Themes pill sends out two soft rings (after the landing's entrance), then stays still
  useEffect(() => {
    if (!launcher || seenTip || reduce) return;
    ring.value = withDelay(5400, withRepeat(withSequence(withTiming(1, { duration: 1300, easing: ease }), withTiming(0, { duration: 0 })), 2, false));
  }, [launcher, seenTip, reduce, ring]);
  const ringStyle = useAnimatedStyle(() => ({ opacity: ring.value === 0 ? 0 : 0.55 * (1 - ring.value), transform: [{ scaleX: 1 + 0.25 * ring.value }, { scaleY: 1 + 0.6 * ring.value }] }));

  const panel = useAnimatedStyle(() => ({ opacity: 1 - x.value, transform: [{ translateX: x.value * (WIDTH + 40) }] }));

  const setStop = (c: string) => setHero({ fill: fill.map((v, i) => (i === slot ? c : v)) });
  const commitHex = () => {
    const v = hex.trim().replace(/^#?/, '#');
    if (/^#[0-9a-f]{6}$/i.test(v)) setStop(v.toUpperCase());
    setDraft(null);
  };
  const addStop = () => { if (fill.length < 4) { setHero({ fill: [...fill, fill[fill.length - 1]] }); setSlot(fill.length); } };
  const save = () => {
    if (saving.current) return;
    const dupe = custom.some((c) => c.dir === dir && sameFill(c.fill, fill));
    if (dupe) return setMsg('That mix is already in your custom presets');
    if (custom.length >= HERO_CUSTOM_MAX) return setMsg(FULL_MSG);
    setMsg(null);
    saving.current = true;
    const commit = () => { saveCustom(); saving.current = false; };
    // the stops slide together and melt into the gradient, it's saved, then they come back
    melt.value = withSequence(
      withTiming(1, { duration: 750, easing: ease }, (f) => { if (f) scheduleOnRN(commit); }),
      withDelay(500, withTiming(0, { duration: 650, easing: ease })),
    );
  };
  const removeStop = () => { if (fill.length > 2) { setHero({ fill: fill.filter((_, i) => i !== slot) }); setSlot(Math.max(0, slot - 1)); } };

  const iconBtn = [styles.iconBtn, { width: z.btn, height: z.btn, borderRadius: z.btn / 2 }];

  return (
    <>
      {/* labelled launcher, top right */}
      {launcher ? (
        <Animated.View style={[styles.launchSpot, { top: top + 16 }, fade]}>
          <View>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, pill.ring, { borderColor: ink }, own && { borderRadius: 6, borderWidth: 1 }, ringStyle]} />
            <Bouncy accessibilityRole="button" accessibilityLabel={open ? 'Close Site Themes' : 'Site Themes: customize your experience'} aria-expanded={open} onPress={() => toggle(!open)}
              style={[pill.launch, { borderColor: ink }, own && pill.plain]}>
              <Palette size={18} color={ink} paint />
              <Text style={[pill.launchText, { color: ink }, own && pill.plainText]}>Site Themes</Text>
            </Bouncy>
          </View>
        </Animated.View>
      ) : null}

      {/* clear tap-outside layer: no dimming, so the true colors show while you edit */}
      {open ? <Pressable accessibilityLabel="Close Site Themes" onPress={() => toggle(false)} style={StyleSheet.absoluteFill} /> : null}

      {shown ? (
        <Animated.View style={[styles.panel, { top: top + 12, maxHeight: Math.min(Math.max(H / 2, 340), H - top - 24) }, panel, { pointerEvents: open ? 'auto' : 'none' }]} aria-hidden={!open} accessibilityViewIsModal={open}>
          <View style={styles.head}>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>Site Themes</Text>
            <Bouncy accessibilityRole="button" accessibilityLabel={`Reset colors to ${start.name}`} hitSlop={4} onPress={() => { setHero({ fill: start.fill, dir: 'diag' }); setSlot(0); }} style={styles.reset}>
              <Text style={styles.resetText}>Reset colors</Text>
            </Bouncy>
            <Bouncy accessibilityRole="button" accessibilityLabel="Close" hitSlop={4} onPress={() => toggle(false)} style={[styles.iconBtn, styles.close]}>
              <Close size={15} color={INK} />
            </Bouncy>
          </View>

          <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.pairs}>
              <Pair label="Style" value={look} onPick={(k) => useUI.getState().setLook(k)} options={[['playful', 'Playful', 'Playful: bold and colorful'], ['ledger', 'Ledger', 'Ledger: a quiet planner']] as const} />
              <Pair label="Light or dark" value={mode} onPick={(k) => useUI.getState().setTheme(k)} options={[['light', 'Light', 'Light'], ['dark', 'Dark', 'Dark']] as const} />
            </View>
            <View style={[styles.row, { marginBottom: 10 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchName}>Minimal</Text>
                <Text style={styles.switchSay}>No backgrounds or extras</Text>
              </View>
              <View style={{ width: 118, flexDirection: 'row' }}>
                <Pair label="Minimal" value={minimal ? 'on' : 'off'} onPick={(k) => useUI.setState({ minimal: k === 'on' })}
                  options={[['on', 'On', 'Minimal on: no backgrounds or extras'], ['off', 'Off', 'Minimal off']] as const} />
              </View>
            </View>
            <View style={[styles.row, { marginBottom: 10 }]}>
              <Text style={[styles.foldName, { flex: 1 }]}>Mission Control</Text>
              <View style={{ width: 118, flexDirection: 'row' }}>
                <Pair label="Mission Control" value={mission ? 'on' : 'off'} onPick={(k) => useUI.setState({ mission: k === 'on', missionOpen: false })}
                  options={[['on', 'Show', 'Show Mission Control'], ['off', 'Hide', 'Hide Mission Control']] as const} />
              </View>
            </View>
            {launcher ? <Text style={styles.hint}>{own ? 'Colors and light or dark show inside.' : 'Light or dark shows inside.'}</Text> : null}

            {hasSounds ? (
              <Fold name="Sounds" open={section === 'sounds'} onPress={() => flip('sounds')} aside={<Text style={styles.aside}>{soundSummary(effects, alert)}</Text>}>
                <Sounds />
              </Fold>
            ) : null}

            <Fold name="Presets" open={section === 'presets'} onPress={() => flip('presets')} aside={<Text style={styles.aside}>{presets.find((p) => sameFill(p.fill, fill))?.name ?? 'Your mix'}</Text>}>
              <View style={styles.presets}>
                {presets.map((p) => {
                  const on = sameFill(p.fill, fill);
                  return (
                    <Bouncy still key={p.name} accessibilityRole="button" aria-selected={on} accessibilityLabel={`${p.name} preset`} onPress={() => setHero({ fill: p.fill })} style={[styles.preset, on && styles.presetOn]}>
                      <Swatch fill={p.fill} dir={dir} w={PILL_W - 8} h={22} />
                    </Bouncy>
                  );
                })}
              </View>
            </Fold>

            <Fold name="Custom" open={section === 'custom'} onPress={() => flip('custom')} aside={(
              <View style={styles.row}>
                {section === 'custom' ? null : custom.slice(0, 4).map((c, i) => <View key={c.id} style={[styles.peek, i > 0 && { marginLeft: -6 }]}><Swatch fill={c.fill} dir={c.dir} w={17} h={17} /></View>)}
                <Text style={[styles.aside, { marginLeft: 6 }]}>{custom.length}/{HERO_CUSTOM_MAX}</Text>
              </View>
            )}>
              {custom.length === 0 ? <Text style={styles.hint}>Mix one under Build your own, then tap the green disk to keep it here.</Text> : (
                <View style={styles.presets}>
                  {custom.map((c, i) => {
                    const on = c.dir === dir && sameFill(c.fill, fill);
                    return (
                      <Animated.View key={c.id} exiting={FadeOut.duration(200)} layout={LinearTransition.duration(300).easing(ease)} style={styles.mine}>
                        <Bouncy still accessibilityRole="button" aria-selected={on} accessibilityLabel={`Custom preset ${i + 1}`} onPress={() => setHero({ fill: c.fill, dir: c.dir })} style={[styles.preset, { width: (INNER - GAP) / 2 - 32 }, on && styles.presetOn]}>
                          <Swatch fill={c.fill} dir={c.dir} w={(INNER - GAP) / 2 - 40} h={22} />
                        </Bouncy>
                        <Bouncy accessibilityRole="button" accessibilityLabel={`Delete custom preset ${i + 1}`} hitSlop={4} onPress={() => { removeCustom(c.id); setMsg(null); }} style={styles.del}>
                          <Trash size={14} color={INK} />
                        </Bouncy>
                      </Animated.View>
                    );
                  })}
                </View>
              )}
            </Fold>

            <Fold name="Build your own" open={section === 'build'} onPress={() => flip('build')}>
              <View style={styles.row}>
                <Tray fill={fill} slot={slot} melt={melt} onPick={(i) => { setSlot(i); setDraft(null); }} onAdd={addStop} />
                <Bouncy accessibilityRole="button" accessibilityLabel="Delete this color stop" disabled={fill.length <= 2} onPress={removeStop} style={[iconBtn, fill.length <= 2 && { opacity: 0.35 }]}>
                  <Trash size={16} color={INK} />
                </Bouncy>
                <Bouncy accessibilityRole="button" accessibilityLabel="Save to custom presets" onPress={save} style={[iconBtn, styles.saveBtn]}>
                  <Floppy size={17} color={INK} />
                </Bouncy>
              </View>
              {msg ? <Animated.Text entering={FadeIn.duration(300)} accessibilityRole="alert" style={styles.msg}>{msg}</Animated.Text> : null}
              <View style={styles.swatches}>
                {SWATCHES.map((c) => (
                  <Bouncy still key={c} accessibilityRole="button" accessibilityLabel={`Use ${c}`} onPress={() => setStop(c)}
                    style={[styles.swatch, { backgroundColor: c }, fill[slot]?.toLowerCase() === c.toLowerCase() && styles.swatchOn]} />
                ))}
              </View>
              <View style={styles.row}>
                <View style={styles.hexRow}>
                  <View style={[styles.hexDot, { backgroundColor: fill[slot] }]} />
                  <TextInput
                    value={hex}
                    onChangeText={setDraft}
                    onSubmitEditing={commitHex}
                    onBlur={commitHex}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={7}
                    accessibilityLabel={`Hex color for stop ${slot + 1}`}
                    style={[styles.hex, Platform.OS === 'web' && ({ outlineStyle: 'none', minWidth: 0 } as object)]}
                  />
                </View>
                {DIRS.map((d) => (
                  <Bouncy key={d.key} accessibilityRole="button" accessibilityLabel={`${d.label} gradient`} aria-selected={d.key === dir} onPress={() => setHero({ dir: d.key })} style={[iconBtn, d.key === dir && styles.dirOn]}>
                    <Text style={[styles.halfText, d.key === dir && { color: PAPER }]}>{d.arrow}</Text>
                  </Bouncy>
                ))}
              </View>
            </Fold>
          </ScrollView>
        </Animated.View>
      ) : null}
    </>
  );
}

/** the landing's Site Themes button: the same in both looks */
const pill = StyleSheet.create({
  launch: { height: 40, flexDirection: 'row', gap: 6, paddingLeft: 10, paddingRight: 14, borderRadius: 20, borderWidth: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  launchText: { fontFamily: faces.bold, fontSize: 14 },
  ring: { borderRadius: 20, borderWidth: 2 },
  plain: { height: 44, borderRadius: 6, borderWidth: 1, borderColor: '#CFCFCA', backgroundColor: '#FFFFFF' },
  plainText: { fontFamily: 'IBMPlexSans_500Medium', fontSize: 15 },
});

const styles = themed({
  launchSpot: { position: 'absolute', right: 16, alignItems: 'flex-end' },
  panel: { position: 'absolute', right: 12, width: WIDTH, paddingHorizontal: PAD, paddingTop: 10, borderRadius: 20, backgroundColor: PAPER, borderWidth: 2, borderColor: INK, boxShadow: `4px 4px 0px ${INK}`, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  title: { flex: 1, fontFamily: font.black, fontSize: 18, color: INK, letterSpacing: -0.4 },
  close: { width: 32, height: 32, borderRadius: 16 },
  reset: { minHeight: 32, justifyContent: 'center' },
  resetText: { fontFamily: font.bold, fontSize: 12, color: INK, textDecorationLine: 'underline' },
  pairs: { flexDirection: 'row', gap: GAP, marginBottom: 10 },
  pair: { flex: 1, flexDirection: 'row', height: 38, borderRadius: 19, borderWidth: 2, borderColor: INK, overflow: 'hidden', backgroundColor: '#fff' },
  half: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  halfText: { fontFamily: font.bold, fontSize: 13, color: INK },
  fold: { borderTopWidth: 1, borderColor: 'rgba(17,17,17,0.18)' },
  foldHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 38 },
  foldName: { flex: 1, fontFamily: font.bold, fontSize: 14, color: INK },
  switchName: { fontFamily: font.bold, fontSize: 14, lineHeight: 19, color: INK },
  switchSay: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: '#5F5E66' },
  aside: { fontFamily: font.mono, fontSize: 12, color: '#5F5E66' },
  peek: { borderRadius: 11, borderWidth: 1.5, borderColor: INK, marginRight: 0, overflow: 'hidden' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  preset: { width: PILL_W, height: 34, borderWidth: 2, borderColor: 'transparent', borderRadius: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  presetOn: { borderColor: INK },
  mine: { flexDirection: 'row', alignItems: 'center', width: (INNER - GAP) / 2 },
  del: { width: 30, height: 34, alignItems: 'center', justifyContent: 'center' },
  tray: { borderWidth: 2, borderColor: '#8A7F70', borderStyle: 'dashed', backgroundColor: '#F4ECDD', overflow: 'hidden' },
  trayDot: { position: 'absolute', left: 0 },
  iconBtn: { borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  saveBtn: { backgroundColor: palette.lime },
  msg: { fontFamily: font.bold, fontSize: 12, lineHeight: 17, color: '#B3261E', marginTop: 8 },
  hint: { fontFamily: font.mono, fontSize: 11, lineHeight: 16, color: '#5F5E66', marginBottom: 8 },
  holder: { borderColor: INK },
  addHolder: { borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  addText: { fontFamily: font.black, fontSize: 16, color: INK, lineHeight: 18 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 },
  swatch: { width: z.sw, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: 'rgba(17,17,17,0.35)' },
  swatchOn: { borderWidth: 2.5, borderColor: INK },
  hexRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 2, borderColor: INK, borderRadius: 18, paddingHorizontal: 6, height: 36, backgroundColor: '#fff' },
  hexDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: INK },
  hex: { flex: 1, fontFamily: font.monoBold, fontSize: 16, color: INK },
  soundName: { fontFamily: font.bold, fontSize: 12, color: INK },
  soundRow: { flexDirection: 'row', marginBottom: 4 },
  dirOn: { backgroundColor: INK },
});
