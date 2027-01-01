import { StyleSheet } from 'react-native';
import { isLedger } from './look';
import { ledgerStyle } from './ledger';
import { palette, type ThemeColors } from './tokens';

/**
 * StyleSheet.create for both looks. Each style is written once, for Playful; its Ledger version is worked out here, and
 * reading `styles.name` gives the one for the look on screen. (The landing and screen saver keep StyleSheet.create:
 * they look the same in both.)
 */
type Sheet = Record<string, Record<string, unknown>>;
export const themed = ((styles: Sheet) => {
  const playful = StyleSheet.create(styles as never) as Sheet;
  const ledger = StyleSheet.create(Object.fromEntries(Object.entries(styles).map(([k, s]) => [k, ledgerStyle(s)])) as never) as Sheet;
  const both: Sheet = {};
  for (const k of Object.keys(styles)) Object.defineProperty(both, k, { enumerable: true, get: () => (isLedger() ? ledger : playful)[k] });
  return both;
}) as unknown as typeof StyleSheet.create;

/** A hard offset shadow, for ones drawn in a color from the theme. Ledger has none. */
export const hardShadow = (by: number, color: string) => (isLedger() ? undefined : `${by}px ${by}px 0px ${color}`);
/**
 * Buttons rise 2px and cast a shadow under the mouse. A scrolling (or clipping) box cuts that off when a button sits
 * right at its edge, so the box reaches out a little (`out`) and pads its contents back into place (`in`).
 */
export const liftRoom = StyleSheet.create({ out: { margin: -5 }, in: { padding: 5 } });
/** Ledger's panels lie on the desk: a soft, warm shadow under their lower edge. */
export const restShadow = (c: ThemeColors) => (isLedger() ? { boxShadow: c.mode === 'dark' ? '0px 14px 30px -20px rgba(0,0,0,0.9)' : '0px 14px 30px -22px rgba(60,45,25,0.55)' } : null);
/** The corners of a round button `size` wide; Ledger squares it off. */
export const round = (size: number) => (isLedger() ? 9 : size / 2);
/** The full-screen button stays the logo's lime in Playful, whatever colors are picked. */
export const brandKey = (c: ThemeColors) => (isLedger() ? { fill: c.card, edge: c.edge, ink: c.ink } : { fill: palette.lime, edge: palette.ink, ink: palette.ink });
