import { useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { create } from 'zustand';
import { SheetFrame } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { installSteps } from '../lib/install';

/* "Download the app": installs the website as an app, or shows how. index.html keeps Chrome's offer (`__install`), because
   it can arrive before the app has loaded. */
type Offer = Event & { prompt: () => Promise<unknown> };
const held = window as unknown as { __install?: Offer | null };

const useSheet = create<{ open: boolean }>(() => ({ open: false }));
const close = () => useSheet.setState({ open: false });

const installed = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const watch = (run: () => void) => {
  const m = window.matchMedia('(display-mode: standalone)');
  m.addEventListener('change', run);
  return () => m.removeEventListener('change', run);
};
/** False once it's running as an installed app. */
export const useCanInstall = () => !useSyncExternalStore(watch, installed);

/** Call it from a tap: browsers only show their install window then. An offer works once. */
export function openInstall() {
  const offer = held.__install;
  if (!offer) return useSheet.setState({ open: true });
  held.__install = null;
  offer.prompt().catch(() => useSheet.setState({ open: true }));
}

function InstallSheet() {
  const c = useTheme();
  const { where, steps } = installSteps(navigator.userAgent, navigator.maxTouchPoints);
  return (
    <SheetFrame title="Download the app" onClose={close}>
      <Text style={[styles.words, { color: c.ink }]}>Plan & Figure installs from your browser, with its own icon and window. It’s free, and there’s no app store to go through.</Text>
      <View style={[styles.card, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Text style={[styles.where, { color: c.ink }]} accessibilityRole="header" aria-level={3}>{where}</Text>
        <View role="list" style={styles.steps}>
          {steps.map((s, i) => (
            <View key={s} role="listitem" style={styles.step}>
              <View style={[styles.number, { borderColor: c.edge, backgroundColor: c.lime }]}><Text style={[styles.digit, { color: c.onLime }]}>{i + 1}</Text></View>
              <Text style={[styles.words, styles.grow, { color: c.ink }]}>{s}</Text>
            </View>
          ))}
        </View>
      </View>
      <Text style={[styles.fine, { color: c.muted }]}>The app may keep its own copy of what’s on this device. Sign in there to see your account’s lists and notes. The demo’s may not carry over.</Text>
    </SheetFrame>
  );
}

export function InstallSheetHost() {
  return useSheet((s) => s.open) ? <InstallSheet /> : null;
}

const styles = themed({
  words: { fontFamily: font.medium, fontSize: 16, lineHeight: 23 },
  grow: { flex: 1 },
  card: { borderWidth: stroke, borderRadius: radius.md, padding: 16, marginTop: 14 },
  where: { fontFamily: font.black, fontSize: 17 },
  steps: { gap: 12, marginTop: 12 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  number: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  digit: { fontFamily: font.black, fontSize: 13 },
  fine: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, marginTop: 12 },
});
