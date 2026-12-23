import { useColorScheme } from 'react-native';
import { HERO_DEFAULT, useUI } from '../store/ui';
import { accentsFrom } from './accents';
import { dark, light, type ThemeColors } from './tokens';

// one palette object per picked gradient and mode, so components only re-render when the colors really change
const made = new Map<string, ThemeColors>();
const DEFAULT = HERO_DEFAULT.join().toLowerCase();

function withAccents(base: ThemeColors, fill: string[]): ThemeColors {
  const key = `${base.mode}${fill.join().toLowerCase()}`;
  if (key.endsWith(DEFAULT)) return base; // nothing picked: the app's own colors
  let theme = made.get(key);
  if (!theme) {
    if (made.size > 40) made.clear(); // dragging through colors makes many
    theme = { ...base, ...accentsFrom(fill, [base.bg, base.card, base.cardAlt, base.paper]) };
    made.set(key, theme);
  }
  return theme;
}

/** The saved preference ("system", "light" or "dark") as a palette, with accents from the picked colors. */
export function useTheme(): ThemeColors {
  const pref = useUI((s) => s.theme);
  const fill = useUI((s) => s.heroFill);
  const system = useColorScheme();
  const mode = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  return withAccents(mode === 'dark' ? dark : light, fill);
}
