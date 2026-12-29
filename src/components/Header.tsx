import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type HostInstance } from 'react-native';
import Animated, { FadeInUp, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { Bouncy } from './Bouncy';
import { AmpKey } from './AmpKey';
import { LogoCluster } from './LogoCluster';
import { useTheme } from '../theme/useTheme';
import { font, minTap, motion, PHONE, stroke, type } from '../theme/tokens';
import { themed } from '../theme/styles';
import { useLook } from '../theme/look';
import { useUI } from '../store/ui';
import { useReveal } from './ThemeReveal';
import { useTourTarget } from './tour';
import { openInstall, useCanInstall } from './InstallApp';
import { Dots, Download, Palette, Saver, User } from './Icons';
import { Avatar } from './AccountSheet';
import { useAuth } from '../store/auth';
import { isSupabaseConfigured } from '../lib/supabase';

/** Sun and moon drawn with plain views so the icon can morph between them. */
function SunMoon({ dark }: { dark: boolean }) {
  const c = useTheme();
  const p = useSharedValue(dark ? 1 : 0);
  useEffect(() => { p.value = withSpring(dark ? 1 : 0, motion.spring); }, [dark, p]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${p.value * 180}deg` }] }));
  const rays = useAnimatedStyle(() => ({ opacity: 1 - p.value, transform: [{ scale: 1 - 0.5 * p.value }] }));
  const bite = useAnimatedStyle(() => ({ transform: [{ translateX: 10 - 5 * p.value }, { translateY: -10 + 5 * p.value }] }));
  return (
    <Animated.View style={[styles.icon, spin]}>
      <Animated.View style={[StyleSheet.absoluteFill, rays]}>
        {Array.from({ length: 8 }, (_, i) => (
          <View key={i} style={[styles.ray, { backgroundColor: c.ink, transform: [{ rotate: `${i * 45}deg` }, { translateY: -9 }] }]} />
        ))}
      </Animated.View>
      <View style={[styles.core, { backgroundColor: c.ink }]}>
        <Animated.View style={[styles.bite, { backgroundColor: c.card }, bite]} />
      </View>
    </Animated.View>
  );
}

export function IconButton({ label, onPress, children, refCb }: { label: string; onPress: () => void; children: ReactNode; refCb?: (n: HostInstance | null) => void }) {
  const c = useTheme();
  return (
    <Bouncy
      ref={refCb}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={[styles.btn, { borderColor: c.edge, backgroundColor: c.card }]}
    >
      {children}
    </Bouncy>
  );
}

/** Opens Site Themes. It has its name on it where there's room. */
export function ThemeButton({ short }: { short?: boolean }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const open = () => { useUI.getState().setTools(false); useUI.getState().setHeroPanel(true); };
  const target = useTourTarget('look');
  if (short || width < 900) return <IconButton label="Site Themes: style, colors and sounds" onPress={open} refCb={target}><Palette size={20} color={c.ink} /></IconButton>;
  return (
    <Bouncy ref={target} accessibilityRole="button" accessibilityLabel="Site Themes: style, colors and sounds" onPress={open} hitSlop={4} style={[styles.btn, styles.named, { borderColor: c.edge, backgroundColor: c.card }]}>
      <Palette size={20} color={c.ink} />
      <Text style={[styles.actionText, { color: c.ink }]}>Theme</Text>
    </Bouncy>
  );
}

/** The screen saver, colors, help and the theme switch: always showing on wide screens, behind ··· on phones. */
export function AppTools({ skipTheme, short }: { /** something else needs the room: Theme goes without its name */ short?: boolean; /** the Theme button is already showing beside ··· */ skipTheme?: boolean }) {
  const c = useTheme();
  const openTour = useUI((s) => s.openTour);
  const startReveal = useReveal((s) => s.start);
  const setTheme = useUI((s) => s.setTheme);
  const reduce = useReducedMotion();
  const toggleRef = useRef<HostInstance | null>(null);
  const themeTarget = useTourTarget('theme');
  const isDark = c.mode === 'dark';
  const canInstall = useCanInstall();
  const home = useUI((s) => s.home);
  const { width } = useWindowDimensions();
  const toggle = () => {
    const next = isDark ? 'light' : 'dark';
    if (reduce || !toggleRef.current) return setTheme(next);
    toggleRef.current.measureInWindow((x, y, w, h) => startReveal({ x: x + w / 2, y: y + h / 2 }, next));
  };
  return (<>
    {/* the home page has room for it; other pages don't, and phones have it by name in the tray */}
    {canInstall && home && width >= PHONE ? <IconButton label="Download the app" onPress={openInstall}><Download size={20} color={c.ink} /></IconButton> : null}
    <IconButton label="Screen saver: hide the screen" onPress={() => useUI.getState().setSaver(true)}>
      <Saver size={20} color={c.ink} />
    </IconButton>
    {skipTheme ? null : <ThemeButton short={short} />}
    <IconButton label="How this works" onPress={openTour}>
      <Text style={[styles.q, { color: c.ink }]}>?</Text>
    </IconButton>
    <IconButton label={isDark ? 'Switch to light mode' : 'Switch to dark mode'} onPress={toggle} refCb={(n) => { toggleRef.current = n; themeTarget(n); }}>
      <SunMoon dark={isDark} />
    </IconButton>
  </>);
}

/** The logo, which goes back to the home page. */
export function HomeKey({ small }: { /** just the key, where the row is full */ small?: boolean }) {
  const c = useTheme();
  const home = useUI((s) => s.home);
  const { width } = useWindowDimensions();
  const ledger = useLook((s) => s.look === 'ledger');
  const mark = ledger ? <AmpKey size={30} shadow={false} ink={c.bg} fill={c.ink} />
    : small || width < PHONE ? <AmpKey size={30} /> : <LogoCluster size={28} edge={c.mode === 'dark' ? c.edge : undefined} />;
  if (home) return mark;
  return <Bouncy accessibilityRole="button" accessibilityLabel="Home" hitSlop={8} onPress={() => useUI.getState().goHome()}>{mark}</Bouncy>;
}

/** Phones: opens and closes the row of tools. */
export function MoreButton() {
  const c = useTheme();
  const open = useUI((s) => s.toolsOpen);
  const target = useTourTarget('more');
  return (
    <Bouncy ref={target} accessibilityRole="button" accessibilityLabel={open ? 'Hide tools' : 'Show tools'} aria-expanded={open} hitSlop={4}
      onPress={() => useUI.getState().setTools(!open)} style={[styles.btn, { borderColor: c.edge, backgroundColor: open ? c.tab : c.card }]}>
      <Dots size={20} color={open ? c.onTab : c.ink} />
    </Bouncy>
  );
}

/** Phones: the tools themselves, on a row of their own that opens under the title. */
export function ToolTray({ children, more }: { children: ReactNode; /** a second line of labelled actions */ more?: ReactNode }) {
  const open = useUI((s) => s.toolsOpen);
  const home = useUI((s) => s.home);
  // Tasks has seven tools: closer together where that keeps them on one line
  const { width } = useWindowDimensions();
  const canInstall = useCanInstall();
  const gap = Math.max(2, Math.min(6, Math.floor((width - 40 - 7 * 44) / 6)));
  if (!open) return null;
  return (
    <Animated.View entering={FadeInUp.duration(motion.base)} style={styles.tray} accessibilityRole="toolbar">
      <View style={[styles.trayRow, { columnGap: gap }]}>{children}</View>
      <View style={styles.trayRow}>
        {more}
        {home || width >= 350 ? null : <TrayAction label="Home" onPress={() => useUI.getState().goHome()} />}
        {canInstall ? <TrayAction label="Download the app" onPress={() => { useUI.getState().setTools(false); openInstall(); }} /> : null}
        {home ? null : <TrayAction label="Hide tabs" a11y="Hide the tab bar" onPress={() => useUI.setState({ toolsOpen: false, barHidden: true, footerOpen: false, footerPinned: false })} />}
      </View>
    </Animated.View>
  );
}

export function TrayAction({ label, a11y, danger, onPress }: { label: string; a11y?: string; danger?: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Bouncy accessibilityRole="button" accessibilityLabel={a11y ?? label} onPress={onPress} style={[styles.action, { borderColor: c.edge, backgroundColor: c.card }]}>
      <Text style={[styles.actionText, { color: danger ? c.danger : c.ink }]}>{label}</Text>
    </Bouncy>
  );
}

export function AccountButton() {
  const c = useTheme();
  const openAccount = useAuth((s) => s.openAccount);
  const signedIn = useAuth((s) => !!s.session);
  const authReady = useAuth((s) => s.ready);
  if (!isSupabaseConfigured || !authReady) return null;
  return signedIn ? (
    <Bouncy accessibilityRole="button" accessibilityLabel="Your account" onPress={openAccount} hitSlop={4}><Avatar size={minTap} dot /></Bouncy>
  ) : (
    <IconButton label="Sign in" onPress={openAccount}><User size={20} color={c.ink} /></IconButton>
  );
}

export function Header({ label, title, accent, left }: { label: string; title?: string; accent?: string; /** shown instead of the label */ left?: ReactNode }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const phone = width < PHONE;
  const roomy = width >= 350 && !left; // room for the Theme button beside ···
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.brand}>
          {width >= 350 || !left ? <HomeKey small={!!left} /> : null}
          {left ?? <Text style={[type.label, { color: c.muted, flexShrink: 1 }]} accessibilityRole="text" numberOfLines={1}>{label}</Text>}
        </View>
        <View style={styles.icons}>
          {phone ? <>{roomy ? <ThemeButton /> : null}<MoreButton /></> : <AppTools short={!!left} />}
          <AccountButton />
        </View>
      </View>
      {phone ? <ToolTray><AppTools skipTheme={roomy} /></ToolTray> : null}
      {title ? (
        <Text style={[type.hero, { color: c.ink, marginTop: 14 }]} accessibilityRole="header">
          {title}
          {accent ? <Text style={{ color: c.violet }}>{'\n'}{accent}</Text> : null}
        </Text>
      ) : null}
    </View>
  );
}

const styles = themed({
  wrap: { paddingHorizontal: 20, paddingTop: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  icons: { flexDirection: 'row', gap: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  tray: { gap: 8, marginTop: 10 },
  trayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  action: { minHeight: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: stroke, justifyContent: 'center' },
  actionText: { fontFamily: font.bold, fontSize: 14 },
  btn: { width: minTap, height: minTap, borderRadius: minTap / 2, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  named: { width: 'auto', flexDirection: 'row', gap: 6, paddingHorizontal: 14 },
  q: { fontFamily: font.black, fontSize: 19, lineHeight: 22 },
  icon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', left: 11, top: 10, width: 2, height: 4, borderRadius: 1 },
  core: { width: 13, height: 13, borderRadius: 7, overflow: 'hidden' },
  bite: { position: 'absolute', width: 13, height: 13, borderRadius: 7 },
});
