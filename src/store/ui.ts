import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { uid } from './storage';
import { persisted } from './persist';
import { LEDGER_FILL, ledgerPick } from '../theme/tokens';
import type { Look } from '../theme/look';
import type { AlertSound } from '../lib/soundNotes';

export type Tab = 'tasks' | 'calc' | 'notes' | 'docs';
export type ThemePref = 'system' | 'light' | 'dark';
export type HeroDir = 'down' | 'diag' | 'across';
export type ShelfLook = 'list' | 'books' | 'cabinet';
/** default landing colors (Oat), also what the color panel's Reset returns to */
export const HERO_DEFAULT = ['#F4ECDD', '#E3D3BC', '#C9B49A', '#A8957E'];
export const HERO_CUSTOM_MAX = 10;
export type HeroCustom = { id: string; fill: string[]; dir: HeroDir };

export type Toast = {
  id: string;
  message: string;
  tone?: 'default' | 'reminder';
  action?: { label: string; run: () => void };
  /** waits a minute for its button, instead of a few seconds */
  stay?: boolean;
};

type UIState = {
  tab: Tab;
  /** the home page ("What would you like to do?") covers the tabs; opening anything leaves it (not saved) */
  home: boolean;
  goHome: () => void;
  /** phones and tablets: Your week, opened from the home page (not saved) */
  weekOpen: boolean;
  setWeekOpen: (open: boolean) => void;
  /** Playful or Ledger, and Ledger's own colors: it starts in black and gray whatever was picked before (saved) */
  look: Look;
  ledgerFill: string[];
  setLook: (look: Look) => void;
  theme: ThemePref;
  /** plain pages, for people who find the backgrounds and decoration too busy. Saved, follows the account, and signing out leaves it on */
  minimal: boolean;
  tourOpen: boolean;
  /** a first visit: the walkthrough opens once the page is clear (not saved) */
  tourWaiting: boolean;
  tourStep: number;
  seenTour: boolean;
  toast: Toast | null;
  /** footer under the tab bar; `footerPinned` means the arrow opened it, so scrolling won't close it */
  footerOpen: boolean;
  /** landing view: shown on every web visit, and on first launch on phones (`seenLanding` is saved) */
  landingOpen: boolean;
  seenLanding: boolean;
  /** nobody is signed in and the demo isn't on, so the landing stays up on phones too (not saved) */
  locked: boolean;
  /** using the app without an account (saved) */
  demo: boolean;
  /** phones: the row of tools behind the ··· button (not saved) */
  toolsOpen: boolean;
  setTools: (open: boolean) => void;
  /** the tab bar is swiped away, leaving its arrow (not saved) */
  barHidden: boolean;
  setBarHidden: (hidden: boolean) => void;
  /** the task pad fills the window (not saved) */
  fullPad: boolean;
  setFullPad: (on: boolean) => void;
  /** the screen saver covers the app: it hides the screen but doesn't lock it (not saved) */
  saver: boolean;
  setSaver: (on: boolean) => void;
  /** back to the landing, with everything on top of the app closed */
  lock: () => void;
  /** sounds, saved for this device only: a phone can be silent while the computer isn't. Signing out leaves them alone */
  effects: boolean;
  alertSound: AlertSound;
  /** Mission Control, saved for this device: showing at all, the side it's stuck to, and how far down (0 to 1) */
  mission: boolean;
  missionSide: 'left' | 'right';
  missionAt: number;
  /** its panel is open (not saved) */
  missionOpen: boolean;
  /** landing hero colors: 2-4 gradient stops and a direction, picked in the hero color panel */
  heroFill: string[];
  heroDir: HeroDir;
  /** gradients saved from "Build your own", at most HERO_CUSTOM_MAX */
  heroCustom: HeroCustom[];
  /** the color panel, opened from the landing's Site Themes pill or the app toolbar (not saved) */
  heroPanelOpen: boolean;
  /** the color panel has been opened once, so the landing's Site Themes pill no longer pulses */
  seenColorTip: boolean;
  footerPinned: boolean;
  /** how the shelf draws your lists (saved, and follows you between devices) */
  shelfLook: ShelfLook;
  /** the calendar the app made in their Google account ('' for none): saved with the settings, so every device sends to the same one */
  googleCalendarId: string;
  /** the shelf sheet on phones (not saved; wide screens show the shelf all the time) */
  shelfOpen: boolean;
  /** a list just saved to the shelf: the shelf opens Saved and lights it up for a moment (not saved) */
  shelfFlash: string | null;
  flashShelf: (id: string | null) => void;
  setShelfLook: (l: ShelfLook) => void;
  /** wide screens: the shelf and the right panel fold to slim rails (saved) */
  shelfFolded: boolean;
  sideFolded: boolean;
  setFolded: (p: { shelf?: boolean; side?: boolean }) => void;
  /** the calendar in the middle pane: month or week, or closed (not saved) */
  calendar: 'month' | 'week' | null;
  /** the day the calendar is looking at, and the day picked in it */
  calendarAt: number;
  calendarDay: number | null;
  openCalendar: (view?: 'month' | 'week', at?: number, day?: number | null) => void;
  closeCalendar: () => void;
  /** the picked day's panel under the calendar: open, or shrunk to its title (not saved) */
  dayBarOpen: boolean;
  /** a task to light up and scroll to in the list (from the calendar or the week panel) */
  focusTask: string | null;
  /** "New task" was pressed somewhere else: Tasks opens with the cursor in its add field */
  compose: boolean;
  newTask: () => void;
  setShelfOpen: (open: boolean) => void;
  setTab: (t: Tab) => void;
  setTheme: (t: ThemePref) => void;
  openTour: () => void;
  closeTour: () => void;
  setTourStep: (n: number) => void;
  showToast: (t: Omit<Toast, 'id'>) => void;
  hideToast: (id?: string) => void;
  toggleFooter: () => void;
  closeLanding: () => void;
  setHero: (h: { fill?: string[]; dir?: HeroDir }) => void;
  /** saves the current hero gradient; 'full' when there's no room, 'dupe' when it's already saved */
  saveHeroCustom: () => 'saved' | 'full' | 'dupe';
  removeHeroCustom: (id: string) => void;
  setHeroPanel: (open: boolean) => void;
  setFooterFromScroll: (open: boolean) => void;
};

export const useUI = create<UIState>()(
  persist(
    (set, get) => ({
      tab: 'tasks',
      home: true,
      goHome: () => set({ home: true, fullPad: false, toolsOpen: false, calendar: null, calendarDay: null, footerOpen: false, footerPinned: false }),
      weekOpen: false,
      setWeekOpen: (weekOpen) => set({ weekOpen }),
      look: 'ledger',
      ledgerFill: LEDGER_FILL,
      setLook: (look) => set({ look }),
      theme: 'system',
      minimal: false,
      tourOpen: false,
      tourWaiting: false,
      tourStep: 0,
      seenTour: false,
      toast: null,
      footerOpen: false,
      landingOpen: true,
      seenLanding: false,
      locked: false,
      demo: false,
      toolsOpen: false,
      setTools: (toolsOpen) => set({ toolsOpen }),
      barHidden: false,
      setBarHidden: (barHidden) => set(barHidden ? { barHidden, footerOpen: false, footerPinned: false } : { barHidden }),
      fullPad: false,
      setFullPad: (fullPad) => set({ fullPad, toolsOpen: false, footerOpen: false, footerPinned: false }),
      saver: false,
      setSaver: (saver) => set({ saver, toolsOpen: false }),
      lock: () => set({ home: true, missionOpen: false, weekOpen: false, saver: false, landingOpen: true, locked: true, demo: false, fullPad: false, toolsOpen: false, barHidden: false, tourWaiting: false, tourOpen: false, heroPanelOpen: false, shelfOpen: false }),
      effects: true,
      alertSound: 'chime',
      mission: true,
      missionSide: 'right',
      missionAt: 0.4,
      missionOpen: false,
      heroFill: HERO_DEFAULT,
      heroDir: 'diag',
      heroCustom: [],
      heroPanelOpen: false,
      seenColorTip: false,
      footerPinned: false,
      shelfLook: 'list',
      googleCalendarId: '',
      shelfOpen: false,
      shelfFlash: null,
      flashShelf: (shelfFlash) => set({ shelfFlash }),
      setShelfLook: (shelfLook) => set({ shelfLook }),
      shelfFolded: false,
      sideFolded: false,
      setFolded: ({ shelf, side }) => set((s) => ({ shelfFolded: shelf ?? s.shelfFolded, sideFolded: side ?? s.sideFolded })),
      calendar: null,
      calendarAt: Date.now(),
      calendarDay: null,
      openCalendar: (view, at, day) => set((s) => ({
        // the calendar lives in Tasks
        tab: 'tasks', home: false, weekOpen: false,
        // picking another day opens its panel again
        dayBarOpen: day != null && day !== s.calendarDay ? true : s.dayBarOpen,
        calendar: view ?? s.calendar ?? 'month', calendarAt: at ?? s.calendarAt, calendarDay: day === undefined ? s.calendarDay : day,
      })),
      closeCalendar: () => set({ calendar: null, calendarDay: null }),
      dayBarOpen: true,
      focusTask: null,
      compose: false,
      newTask: () => { get().setTab('tasks'); set({ compose: true }); },
      setShelfOpen: (shelfOpen) => set({ shelfOpen }),
      // the calendar covers Tasks, so picking a tab always shows that tab itself
      setTab: (tab) => set({ tab, calendar: null, calendarDay: null, home: false, weekOpen: false, tourStep: 0, fullPad: false, toolsOpen: false }),
      setTheme: (theme) => set({ theme }),
      openTour: () => set({ tourOpen: true, tourWaiting: false, missionOpen: false, tourStep: 0, toolsOpen: false, barHidden: false }),
      closeTour: () => set({ tourOpen: false, seenTour: true }),
      setTourStep: (tourStep) => set({ tourStep }),
      showToast: (t) => set({ toast: { ...t, id: uid() } }),
      hideToast: (id) => { if (!id || get().toast?.id === id) set({ toast: null }); },
      setHero: ({ fill, dir }) => set((s) => ({ ...(fill && (inLedger(s) ? { ledgerFill: fill } : { heroFill: fill })), heroDir: dir ?? s.heroDir })),
      saveHeroCustom: () => {
        const { heroDir, heroCustom } = get();
        const heroFill = selectFill(get());
        const key = (f: string[], d: HeroDir) => d + f.join('').toLowerCase();
        if (heroCustom.some((c) => key(c.fill, c.dir) === key(heroFill, heroDir))) return 'dupe';
        if (heroCustom.length >= HERO_CUSTOM_MAX) return 'full';
        set({ heroCustom: [...heroCustom, { id: uid(), fill: heroFill, dir: heroDir }] });
        return 'saved';
      },
      removeHeroCustom: (id) => set((s) => ({ heroCustom: s.heroCustom.filter((c) => c.id !== id) })),
      setHeroPanel: (heroPanelOpen) => set(heroPanelOpen ? { heroPanelOpen, seenColorTip: true } : { heroPanelOpen }),
      closeLanding: () => set({ landingOpen: false, seenLanding: true, locked: false, heroPanelOpen: false }),
      toggleFooter: () => {
        if (get().barHidden) { set({ barHidden: false }); return; } // the first tap brings the tabs back
        const open = !get().footerOpen; set({ footerOpen: open, footerPinned: open });
      },
      setFooterFromScroll: (open) => {
        const s = get();
        if (open && !s.footerOpen && !s.barHidden) set({ footerOpen: true });
        else if (!open && s.footerOpen && !s.footerPinned) set({ footerOpen: false });
      },
    }),
    persisted('ui', {
      version: 1,
      partialize: ({ minimal, effects, alertSound, mission, missionSide, missionAt, tab, theme, look, ledgerFill, demo, seenTour, seenLanding, heroFill, heroDir, heroCustom, seenColorTip, footerOpen, footerPinned, shelfLook, googleCalendarId, shelfFolded, sideFolded }) =>
        ({ minimal, effects, alertSound, mission, missionSide, missionAt, tab, theme, look, ledgerFill, demo, seenTour, seenLanding, heroFill, heroDir, heroCustom, seenColorTip, footerOpen, footerPinned, shelfLook, googleCalendarId, shelfFolded, sideFolded }),
    }),
  ),
);

/** True while the landing view covers the app. */
export const selectLanding = (s: UIState) => s.landingOpen && (process.env.EXPO_OS === 'web' || !s.seenLanding || s.locked);

/** Ledger has colors of its own. */
const inLedger = (s: UIState) => s.look === 'ledger';
/** The colors the color panel is editing. */
export const selectFill = (s: UIState) => (inLedger(s) ? ledgerPick(s.ledgerFill) : s.heroFill);

/** What the interface goes back to when the device is emptied. */
export const resetPersonal = () => ({
  tab: 'tasks' as Tab, home: true, weekOpen: false, look: 'ledger' as Look, ledgerFill: LEDGER_FILL, demo: false, seenTour: false, seenColorTip: false, heroFill: HERO_DEFAULT, heroDir: 'diag' as HeroDir, heroCustom: [] as HeroCustom[],
  shelfLook: 'list' as ShelfLook, googleCalendarId: '', shelfOpen: false, shelfFlash: null, calendar: null, calendarDay: null, calendarAt: Date.now(), focusTask: null, toast: null,
});
