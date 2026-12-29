import { useRef, useEffect, useState } from "react";
import { Platform, StyleSheet, View, useWindowDimensions, type ViewInstance } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut, SlideInLeft, SlideInRight } from 'react-native-reanimated';
// import each weight from its own path so only the fonts in use are bundled
import { loadAsync, useFonts } from 'expo-font';
import { BricolageGrotesque_400Regular } from '@expo-google-fonts/bricolage-grotesque/400Regular';
import { BricolageGrotesque_500Medium } from '@expo-google-fonts/bricolage-grotesque/500Medium';
import { BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque/600SemiBold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { JetBrainsMono_600SemiBold } from '@expo-google-fonts/jetbrains-mono/600SemiBold';
import { IBMPlexSans_400Regular } from '@expo-google-fonts/ibm-plex-sans/400Regular';
import { IBMPlexSans_500Medium } from '@expo-google-fonts/ibm-plex-sans/500Medium';
import { IBMPlexSans_600SemiBold } from '@expo-google-fonts/ibm-plex-sans/600SemiBold';
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono/600SemiBold';

import { Backdrop } from './src/components/Backdrop';
import { BAR_H, BAR_H_CLOSED, BottomBar } from './src/components/BottomBar';
import { Footer, FOOTER_H } from './src/components/Footer';
import { Landing } from './src/components/Landing';
import { ScreenSaver } from './src/components/ScreenSaver';
import { HeroPanel } from './src/components/HeroPanel';
import { AccountSheetHost } from './src/components/AccountSheet';
import { ListSheetsHost, useListSheets } from './src/components/Shelf';
import { DueSheetHost } from './src/components/DueEditor';
import { DayDragGhost } from './src/components/dayDrag';
import { PlanSheetHost, closePlan } from './src/components/PlanSheet';
import { CalendarExtrasHost, closeCalendarExtras } from './src/components/CalendarExtras';
import { ExportSheetHost } from './src/components/ExportSheet';
import { LockSheetHost } from './src/components/NoteLock';
import { PhotoViewerHost } from './src/components/NotePhotos';
import { SplitCostsHost } from './src/components/SplitCosts';
import { InviteSheetHost } from './src/components/InviteSheet';
import { GuestPage, useInvitation } from './src/components/GuestPage';
import { NewNoteHost } from './src/components/NewNote';
import { CalcSheetsHost } from './src/components/CalcSheets';
import { CurrencyPickerHost } from './src/components/Currency';
import { UnitPickerHost } from './src/components/Units';
import './src/store/sync'; // starts background sync when Supabase is configured
import { Toast } from './src/components/Toast';
import { InstallSheetHost } from './src/components/InstallApp';
import { MissionControl } from './src/components/MissionControl';
import { HelpTour } from './src/components/HelpTour';
import { ThemeReveal } from './src/components/ThemeReveal';
import { TaskLink } from './src/components/TaskLink';
import { Visits } from './src/components/Visits';
import { ReminderWatcher } from './src/components/ReminderWatcher';
import { NoteEditorHost } from './src/components/NoteEditor';
import { PopOutWindow } from './src/components/PopOutWindow';
import { Home, HOME_WIDE, WeekSheetHost } from './src/components/Home';
import { TasksScreen, WIDE } from './src/screens/TasksScreen';
import { CalcScreen } from './src/screens/CalcScreen';
import { NotesScreen } from './src/screens/NotesScreen';
import { useTheme } from './src/theme/useTheme';
import { useLook } from './src/theme/look';
import { useUI, selectLanding, type Tab } from './src/store/ui';
import { useTasks } from './src/store/tasks';
import { useLists } from './src/store/lists';
import { useNotes } from './src/store/notes';
import { useCalc } from './src/store/calc';
import { useDrafts } from './src/store/drafts';
import { useRates } from './src/store/rates';
import { useUnits } from './src/store/units';
import { useWeather } from './src/store/weather';
import { useGoogleCalendar } from './src/store/googleCalendar';
import { syncAcrossTabs } from './src/store/persist';

SplashScreen.preventAutoHideAsync().catch(() => {});

const order: Tab[] = ['tasks', 'calc', 'notes', 'docs'];
const stores = [useUI, useLists, useTasks, useNotes, useCalc, useDrafts, useRates, useUnits, useWeather, useGoogleCalendar];

function useHydrated() {
  const [ok, setOk] = useState(() => stores.every((s) => s.persist.hasHydrated()));
  useEffect(() => syncAcrossTabs(stores), []);
  useEffect(() => {
    if (ok) return;
    const check = () => stores.every((s) => s.persist.hasHydrated()) && setOk(true);
    const subs = stores.map((s) => s.persist.onFinishHydration(check));
    check();
    return () => subs.forEach((u) => u());
  }, [ok]);
  return ok;
}

/** Ledger's fonts, fetched only when someone picks it. */
const LEDGER = { IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold, IBMPlexMono_400Regular, IBMPlexMono_600SemiBold };

/** Puts the picked look on screen once its fonts are in (or have failed: system fonts are better than waiting). */
function useShownLook() {
  const look = useUI((s) => s.look);
  useEffect(() => {
    let on = true;
    const show = () => { if (on) useLook.setState({ look }); };
    if (look === 'ledger') loadAsync(LEDGER).then(show, show); else show();
    return () => { on = false; };
  }, [look]);
  const shown = useLook((s) => s.look);
  return { shown, settled: shown === look };
}

function Shell() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const tab = useUI((s) => s.tab);
  // slide direction follows tab order (derived during render from the previous tab)
  const [view, setView] = useState({ tab, dir: 1 });
  if (view.tab !== tab) setView({ tab, dir: order.indexOf(tab) >= order.indexOf(view.tab) ? 1 : -1 });
  const dir = view.dir;
  const landing = useUI(selectLanding);
  const saver = useUI((s) => s.saver);
  // tasks spread out on tablets and desktops (shelf, list, details); the other tabs keep the phone column
  const { width } = useWindowDimensions();
  const home = useUI((s) => s.home);
  const wide = home ? width >= HOME_WIDE : tab === 'tasks' && width >= WIDE;

  useEffect(() => {
    // on web, while the landing is up, keep index.html's pre-load hero gradient behind it (setBackgroundColorAsync
    // paints the page body on web, so it waits too); once the landing closes, the theme color replaces it
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    if (!(web && landing)) SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
    if (web) {
      if (!landing) document.body.style.background = c.bg;
      document.documentElement.style.colorScheme = c.mode;
      let meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) { meta = document.createElement('meta'); meta.setAttribute('name', 'theme-color'); document.head.appendChild(meta); }
      meta.setAttribute('content', c.bg);
    }
  }, [c, landing]);

  const Screen = home ? Home : tab === 'tasks' ? TasksScreen : tab === 'calc' ? CalcScreen : NotesScreen; // Docs is NotesScreen too, showing only sheets
  const footerOpen = useUI((s) => s.footerOpen);
  const barHidden = useUI((s) => s.barHidden);
  const fullPad = useUI((s) => s.fullPad) && tab === 'tasks' && !home;
  // whoever comes in next doesn't find a sheet about the last person's list open
  useEffect(() => { if (landing) { useListSheets.getState().close(); closePlan(); closeCalendarExtras(); } }, [landing]);
  // web: while the landing or the screen saver covers the app, Tab and screen readers skip what's behind it
  const behind = useRef<ViewInstance>(null);
  const footer = useRef<ViewInstance>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    for (const el of [behind.current, footer.current]) (el as unknown as HTMLElement | null)?.toggleAttribute('inert', landing || saver);
  }, [landing, saver]);
  const footerInset = Math.max(insets.bottom, 4);

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <StatusBar style={c.mode === 'dark' ? 'light' : 'dark'} />
      <Backdrop />
      <View ref={behind} style={[styles.column, wide && styles.columnWide, fullPad && styles.columnFull, { paddingTop: insets.top + (fullPad ? 0 : 8) }]}>
        <Animated.View
          key={home ? 'home' : tab}
          entering={(dir > 0 && !home ? SlideInRight : SlideInLeft).springify().damping(22).mass(0.7)}
          exiting={FadeOut.duration(120)}
          style={[styles.screen, fullPad && { marginBottom: insets.bottom }]}
        >
          <Screen />
        </Animated.View>
        <View style={(fullPad || home) && styles.gone}><BottomBar wide={wide} /></View>
      </View>
      <View ref={footer} style={(fullPad || home) && styles.gone}><Footer inset={footerInset} /></View>
      {landing || saver ? null : <MissionControl top={insets.top + 8} bottom={fullPad || home ? insets.bottom + 12 : BAR_H + footerInset} />}
      <NoteEditorHost />
      <PopOutWindow />
      <WeekSheetHost />
      <ListSheetsHost />
      <ExportSheetHost />
      <PlanSheetHost />
      <CalendarExtrasHost />
      <PhotoViewerHost />
      <LockSheetHost />
      <SplitCostsHost />
      <InviteSheetHost />
      <NewNoteHost />
      <CurrencyPickerHost />
      <UnitPickerHost />
      <CalcSheetsHost />
      <DueSheetHost />
      {/* the Site Themes panel, opened from the toolbar's Theme button (the landing brings its own) */}
      {landing ? null : (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <HeroPanel ink={c.ink} top={insets.top} launcher={false} />
        </View>
      )}
      {landing ? <Landing /> : null}
      {/* above the landing too: signing in starts there */}
      <AccountSheetHost />
      <InstallSheetHost />
      <DayDragGhost />
      <Toast bottom={landing || fullPad || home ? insets.bottom + 16 : (barHidden ? BAR_H_CLOSED : BAR_H) + footerInset + (footerOpen ? FOOTER_H : 0) + 12} />
      <HelpTour />
      <ThemeReveal />
      <ReminderWatcher />
      <TaskLink />
      <Visits />
      {/* last, so nothing on the screen shows over it */}
      {saver ? <ScreenSaver /> : null}
    </View>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_400Regular, BricolageGrotesque_500Medium, BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold, JetBrainsMono_400Regular, JetBrainsMono_600SemiBold,
  });
  const hydrated = useHydrated();
  const { shown, settled } = useShownLook();
  const { guest, leave } = useInvitation();
  const [started, setStarted] = useState(false);
  const ready = started || ((fontsLoaded || !!fontError) && hydrated && settled);
  if (ready && !started) setStarted(true); // later look changes don't blank the app while fonts load

  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Animated.View entering={FadeIn.duration(300)} style={{ flex: 1 }}>
          {guest ? <GuestPage key={guest.token} token={guest.token} stop={guest.stop} leave={leave} /> : <Shell key={shown} />}
        </Animated.View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  column: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  columnWide: { maxWidth: 1360 },
  columnFull: { maxWidth: '100%' },
  gone: { display: 'none' },
  screen: { flex: 1, overflow: 'hidden', marginBottom: 10 },
});
