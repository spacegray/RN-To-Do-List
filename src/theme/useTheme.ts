import { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';
import { HERO_DEFAULT, useUI } from '../store/ui';
import { accentsFrom } from './accents';
import { useLook } from './look';
import { dark, LEDGER_FILL, ledgerDark, ledgerLight, ledgerPanel, ledgerPanelDark, ledgerPick, light, type ThemeColors } from './tokens';

// one palette object per picked gradient and mode, so components only re-render when the colors really change
const made = new Map<string, ThemeColors>();

function withAccents(base: ThemeColors, fill: string[], start: string[]): ThemeColors {
  if (fill.join().toLowerCase() === start.join().toLowerCase()) return base; // nothing picked: the look's own colors
  const key = `${base.bg}${fill.join().toLowerCase()}`;
  let theme = made.get(key);
  if (!theme) {
    if (made.size > 40) made.clear(); // dragging through colors makes many
    theme = { ...base, ...accentsFrom(fill, [base.bg, base.card, base.cardAlt, base.paper]) };
    made.set(key, theme);
  }
  return theme;
}

/** Everything inside is drawn on charcoal in Ledger (the shelf, the tab bar). Playful takes no notice. */
export const Charcoal = createContext(false);

/** The saved preference ("system", "light" or "dark") as a palette, with accents from the picked colors. */
export function useTheme(): ThemeColors {
  const pref = useUI((s) => s.theme);
  const ledger = useLook((s) => s.look === 'ledger');
  const fill = useUI((s) => (ledger ? s.ledgerFill : s.heroFill));
  const panel = useContext(Charcoal);
  const system = useColorScheme();
  const mode = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  if (ledger) return withAccents(mode === 'dark' ? (panel ? ledgerPanelDark : ledgerDark) : panel ? ledgerPanel : ledgerLight, ledgerPick(fill), LEDGER_FILL);
  return withAccents(mode === 'dark' ? dark : light, fill, HERO_DEFAULT);
}
