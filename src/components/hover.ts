import type { ViewStyle } from 'react-native';
import { hoverFill, hoverSolid, mix } from '../theme/accents';
import { isLedger } from '../theme/look';
import type { ThemeColors } from '../theme/tokens';

/*
 * The color a button or row takes under the mouse, or for a moment when it's tapped. Plain ones fill with the opposite
 * of the accent color (Ledger tints them with the accent itself); filled ones shift their own.
 */

const plain = new WeakMap<ThemeColors, string>();
export function plainHover(c: ThemeColors): string {
  let fill = plain.get(c);
  if (!fill) { fill = isLedger() ? mix(c.card, c.gradient[0], 0.16) : hoverFill(c.violet, c.card, [c.ink, c.muted]); plain.set(c, fill); }
  return fill;
}

/** The hover fill for something drawn with `style`; null when it's only words or an icon, with nothing to fill. */
export function hoverFor(c: ThemeColors, style: ViewStyle | undefined): string | null {
  const bg = style?.backgroundColor;
  const lined = !!style?.borderWidth || !!style?.borderBottomWidth;
  if (bg === undefined) return lined ? plainHover(c) : null;
  if (typeof bg !== 'string') return null;
  if ([c.card, c.cardAlt, c.bg, c.paper, c.taupe, 'transparent'].includes(bg)) return plainHover(c);
  return /^#[0-9a-f]{6}$/i.test(bg) ? hoverSolid(bg) : null;
}

/** Web: colors ease in instead of snapping. */
export const eased = (process.env.EXPO_OS === 'web' ? { transitionProperty: 'background-color, box-shadow, border-color', transitionDuration: '160ms' } : {}) as ViewStyle;
