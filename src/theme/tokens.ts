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

/** Ledger starts in ink and gray; the first two stops are what its accents are made from. */
export const LEDGER_FILL = ['#1B1C1F', '#5C5E66'];

const plain = (ink: string, on: string, soft: string, second: string): Accents => ({
  violet: ink, coral: ink, soft, lime: ink, tab: ink, onTab: on,
  onViolet: on, onCoral: on, onSoft: ink, onLime: on, eq: [ink, ink], onEq: on, gradient: [second, ink],
});

export const ledgerLight: ThemeColors = {
  mode: 'light',
  bg: '#F7F7F5', grid: 'transparent', card: '#FFFFFF', cardAlt: '#F1F1EE',
  ink: '#1B1C1F', muted: '#5C5E66', edge: '#CFCFCA', inverseInk: '#F7F7F5',
  danger: '#B3261E', scrim: 'rgba(19,20,22,0.45)',
  taupe: '#ECECE8', paper: '#FFFFFF', rule: '#E6E6E2',
  ...plain('#1B1C1F', '#FFFFFF', '#E9E9E5', '#5C5E66'),
};

export const ledgerDark: ThemeColors = {
  mode: 'dark',
  bg: '#131416', grid: 'transparent', card: '#1A1B1E', cardAlt: '#202226',
  ink: '#ECECEA', muted: '#A2A4AB', edge: '#3E4147', inverseInk: '#131416',
  danger: '#FF8A83', scrim: 'rgba(0,0,0,0.6)',
  taupe: '#26282C', paper: '#17181B', rule: '#2A2C30',
  ...plain('#ECECEA', '#131416', '#2C2E33', '#A2A4AB'),
};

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
  hero: { fontSize: 30, lineHeight: 36, letterSpacing: -0.4 },
  title: { fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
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

export function listSwatch(color: string, mode: 'light' | 'dark'): { fill: string; ink: string } {
  const set = LIST_SWATCH[mode] as Record<string, readonly [string, string]>;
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
