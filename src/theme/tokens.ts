/** Design tokens. Components read colors from useTheme() and never hardcode hex. */

import type { Accents } from './accents';
import { LEDGER_FONTS } from './ledger.ts';
import { isLedger } from './look.ts';

export const palette = {
  coral: '#FF5E57',
  violet: '#4B2BFF',
  violetBright: '#8A75FF',
  pink: '#FFB3D1',
  /** soft blue: calculator operators and quiet buttons */
  blue: '#BCD0FF',
  lime: '#D8F55B',
  paper: '#FAF8F3',
  ink: '#111111',
  night: '#0E0D14',
};

export type ThemeColors = Accents & {
  mode: 'light' | 'dark';
  bg: string; grid: string; card: string; cardAlt: string;
  ink: string; muted: string; edge: string; inverseInk: string;
  danger: string; scrim: string;
  taupe: string; paper: string; rule: string;
};

export const light: ThemeColors = {
  mode: 'light',
  bg: palette.paper, grid: 'rgba(17,17,17,0.06)', card: '#FFFFFF', cardAlt: '#F1EEE6',
  ink: palette.ink, muted: '#5F5E66', edge: palette.ink, inverseInk: palette.paper, tab: palette.ink, onTab: palette.paper,
  violet: palette.violet, coral: palette.coral, soft: palette.blue, lime: palette.lime,
  onViolet: '#FFFFFF', onCoral: palette.ink, onSoft: palette.ink, onLime: palette.ink, eq: [palette.violet, palette.coral], onEq: '#FFFFFF',
  danger: '#D93A33', scrim: 'rgba(14,13,20,0.55)',
  taupe: '#E9E3D8', paper: '#FFFDF6', rule: '#DCE6F2',
  gradient: [palette.violet, palette.pink, palette.coral],
};

export const dark: ThemeColors = {
  mode: 'dark',
  bg: palette.night, grid: 'rgba(255,255,255,0.055)', card: '#1A1824', cardAlt: '#24212F',
  ink: '#F4F1EA', muted: '#A9A6B6', edge: '#F4F1EA', inverseInk: palette.night, tab: '#F4F1EA', onTab: palette.night,
  violet: palette.violetBright, coral: palette.coral, soft: palette.blue, lime: palette.lime,
  onViolet: palette.ink, onCoral: palette.ink, onSoft: palette.ink, onLime: palette.ink, eq: [palette.violetBright, palette.coral], onEq: palette.ink,
  danger: '#FF7A73', scrim: 'rgba(0,0,0,0.6)',
  taupe: '#26222C', paper: '#15131D', rule: 'rgba(255,255,255,0.07)',
  gradient: [palette.violetBright, palette.pink, palette.coral],
};

/** Ledger starts in tan and saddle brown, from the leather book on its landing page. */
export const LEDGER_FILL = ['#DCC7A6', '#8A482A'];
/** What it started with before: devices and accounts that saved it never picked anything, so they get the new start. */
const LEDGER_WAS = ['#1B1C1F', '#5C5E66'];
export const ledgerPick = (fill: string[]) => (fill.join().toUpperCase() === LEDGER_WAS.join() ? LEDGER_FILL : fill);

/** Stone desk, ivory paper, and leather for what matters. */
export const ledgerLight: ThemeColors = {
  mode: 'light',
  bg: '#E4E2DD', grid: 'transparent', card: '#FCFAF5', cardAlt: '#F1EFE9',
  ink: '#1D1C1B', muted: '#5E5950', edge: '#CFC8BA', inverseInk: '#FCFAF5', tab: '#242426', onTab: '#F3F0EA',
  violet: '#8A482A', coral: '#8A482A', soft: '#E9DDC8', lime: '#DCC7A6',
  onViolet: '#FFFFFF', onCoral: '#FFFFFF', onSoft: '#1D1C1B', onLime: '#1D1C1B', eq: ['#8A482A', '#8A482A'], onEq: '#FFFFFF',
  danger: '#A3261C', scrim: 'rgba(29,26,22,0.48)',
  taupe: '#EAE6DD', paper: '#FCFAF5', rule: '#E3DDD0',
  gradient: ['#B8976A', '#8A482A'],
};

export const ledgerDark: ThemeColors = {
  mode: 'dark',
  bg: '#181715', grid: 'transparent', card: '#23211F', cardAlt: '#1F1D1B',
  ink: '#F0EBE1', muted: '#B0A99C', edge: '#48433C', inverseInk: '#181715', tab: '#E9E2D4', onTab: '#1D1C1B',
  violet: '#DDA982', coral: '#C98255', soft: '#3B342B', lime: '#CDB48C',
  onViolet: '#1D1C1B', onCoral: '#1D1C1B', onSoft: '#F0EBE1', onLime: '#1D1C1B', eq: ['#C98255', '#C98255'], onEq: '#1D1C1B',
  danger: '#FF9B8E', scrim: 'rgba(0,0,0,0.6)',
  taupe: '#2A2724', paper: '#22201D', rule: '#37332D',
  gradient: ['#CDB48C', '#C98255'],
};

/** Ledger's charcoal parts: the shelf beside a page, and the tab bar. */
export const ledgerPanel: ThemeColors = {
  mode: 'dark',
  bg: '#242426', grid: 'transparent', card: '#2D2D2F', cardAlt: '#353436',
  ink: '#F3F0EA', muted: '#B9B3A8', edge: '#4B4A4A', inverseInk: '#242426', tab: '#FCFAF5', onTab: '#1D1C1B',
  violet: '#DCC7A6', coral: '#DCC7A6', soft: '#3E3C3A', lime: '#DCC7A6',
  onViolet: '#1D1C1B', onCoral: '#1D1C1B', onSoft: '#F3F0EA', onLime: '#1D1C1B', eq: ['#8A482A', '#8A482A'], onEq: '#FFFFFF',
  danger: '#FF9B8E', scrim: 'rgba(0,0,0,0.6)',
  taupe: '#2D2D2F', paper: '#242426', rule: '#3E3D3E',
  gradient: ['#DCC7A6', '#B8976A'],
};
/** On a dark page they sit deeper than the desk. */
export const ledgerPanelDark: ThemeColors = { ...ledgerPanel, bg: '#0F0E0D', card: '#1D1B19', cardAlt: '#26231F', edge: '#3D3934', taupe: '#1D1B19', paper: '#0F0E0D', rule: '#2C2925' };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;
export const stroke = 2;
/** The same line, for sizes worked out while drawing: Ledger's is thinner. */
export const line = () => (isLedger() ? 1 : stroke);

/** Playful's fonts by name: the landing and screen saver use these in either look. */
export const faces = {
  regular: 'BricolageGrotesque_400Regular',
  medium: 'BricolageGrotesque_500Medium',
  semibold: 'BricolageGrotesque_600SemiBold',
  bold: 'BricolageGrotesque_700Bold',
  black: 'BricolageGrotesque_800ExtraBold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_600SemiBold',
} as const;
/** The look's fonts. Inside `themed()` these are always the Playful names, which it swaps itself. */
export const font = Object.defineProperties({}, Object.fromEntries(Object.entries(faces).map(([k, v]) =>
  [k, { enumerable: true, get: () => (isLedger() ? LEDGER_FONTS[v] : v) }]))) as { readonly [K in keyof typeof faces]: string };

const scale = {
  hero: { fontFamily: faces.black, fontSize: 36, lineHeight: 38, letterSpacing: -1 },
  title: { fontFamily: faces.black, fontSize: 24, lineHeight: 29, letterSpacing: -0.4 },
  /** what people write: task names, note text */
  entry: { fontFamily: faces.semibold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: faces.semibold, fontSize: 16, lineHeight: 22 },
  small: { fontFamily: faces.medium, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: faces.mono, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, textTransform: 'uppercase' as const },
} as const;
const ledgerScale: Record<string, object> = {
  hero: { fontSize: 36, lineHeight: 40, letterSpacing: 0.2 },
  title: { fontSize: 22, lineHeight: 28, letterSpacing: 0.2 },
  entry: { letterSpacing: 0.2 }, body: { letterSpacing: 0.2 }, small: { fontSize: 15, letterSpacing: 0.18 },
  label: { fontSize: 14, lineHeight: 18, letterSpacing: 0.17, textTransform: 'none' },
};
/** The text sizes, in the look's fonts. */
export const type = Object.defineProperties({}, Object.fromEntries(Object.entries(scale).map(([k, v]) => {
  const plain = { ...v, fontFamily: LEDGER_FONTS[v.fontFamily], ...ledgerScale[k] };
  return [k, { enumerable: true, get: () => (isLedger() ? plain : v) }];
}))) as { readonly [K in keyof typeof scale]: (typeof scale)[K] };

/** Motion: one spring and two durations, so every animation feels related. */
export const motion = {
  spring: { damping: 18, stiffness: 220, mass: 0.8 },
  fast: 160,
  base: 260,
} as const;

export const minTap = 44;

/** Narrower than this, tools move behind the ··· button. */
export const PHONE = 600;

/** List colours (the keys are stored in the database). `ink` is the readable text colour on top of each. */
const LIST_SWATCH = {
  light: {
    violet: ['#4B2BFF', '#FFFFFF'], coral: ['#FF5E57', '#111111'], pink: ['#FFB3D1', '#111111'], lime: ['#D8F55B', '#111111'],
    sky: ['#7CC4FF', '#111111'], mint: ['#8FE3C0', '#111111'], sun: ['#FFC94D', '#111111'], taupe: ['#E9E3D8', '#111111'],
  },
  dark: {
    violet: ['#8A75FF', '#111111'], coral: ['#FF5E57', '#111111'], pink: ['#FFB3D1', '#111111'], lime: ['#D8F55B', '#111111'],
    sky: ['#7CC4FF', '#111111'], mint: ['#8FE3C0', '#111111'], sun: ['#FFC94D', '#111111'], taupe: ['#4A4352', '#F4F1EA'],
  },
} as const;

/** Ledger wears the same list colors quieter, like dyed cloth. */
const LEDGER_SWATCH: Record<'light' | 'dark', Record<string, readonly [string, string]>> = {
  light: {
    violet: ['#57507E', '#FFFFFF'], coral: ['#A8512F', '#FFFFFF'], pink: ['#CDA2A0', '#1D1C1B'], lime: ['#A9AA6B', '#1D1C1B'],
    sky: ['#7C9CB0', '#1D1C1B'], mint: ['#8DAE9B', '#1D1C1B'], sun: ['#CFA24E', '#1D1C1B'], taupe: ['#CFC8BA', '#1D1C1B'],
  },
  dark: {
    violet: ['#9A92C4', '#1D1C1B'], coral: ['#CC7A55', '#1D1C1B'], pink: ['#CDA2A0', '#1D1C1B'], lime: ['#A9AA6B', '#1D1C1B'],
    sky: ['#7C9CB0', '#1D1C1B'], mint: ['#8DAE9B', '#1D1C1B'], sun: ['#CFA24E', '#1D1C1B'], taupe: ['#5A544B', '#F0EBE1'],
  },
};

export function listSwatch(color: string, mode: 'light' | 'dark'): { fill: string; ink: string } {
  const set = (isLedger() ? LEDGER_SWATCH : LIST_SWATCH)[mode] as Record<string, readonly [string, string]>;
  const [fill, ink] = set[color] ?? set.violet;
  return { fill, ink };
}

/** Text and highlighter colors for notes, by saved name. Every text color reads clearly on the page and on every highlight. */
export const noteInk = {
  light: {
    tone: { violet: '#4326E8', red: '#A8231D', green: '#12593E', blue: '#0E4F91', gray: '#55545C' },
    hilite: { lime: '#DDF56E', pink: '#FFD0E2', sun: '#FFE38F', sky: '#C9E6FF' },
  },
  dark: {
    tone: { violet: '#B3A5FF', red: '#FF9C96', green: '#8FE3C0', blue: '#8CCBFF', gray: '#B9B6C4' },
    hilite: { lime: '#3A4219', pink: '#582A40', sun: '#4C3C17', sky: '#1F4260' },
  },
} as const;
