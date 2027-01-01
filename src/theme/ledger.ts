/*
 * How a style written for the Playful look becomes its Ledger version. Pure functions (tested with `node --test`):
 * thin lines, squared corners, no hard shadows, and one even, well-spaced sans serif.
 */

export const LEDGER_FONTS: Record<string, string> = {
  BricolageGrotesque_400Regular: 'CreatoDisplay-Regular',
  BricolageGrotesque_500Medium: 'CreatoDisplay-Regular',
  BricolageGrotesque_600SemiBold: 'CreatoDisplay-Medium',
  BricolageGrotesque_700Bold: 'CreatoDisplay-Medium',
  BricolageGrotesque_800ExtraBold: 'CreatoDisplay-Medium',
  JetBrainsMono_400Regular: 'CreatoDisplay-Regular',
  JetBrainsMono_600SemiBold: 'CreatoDisplay-Medium',
};

type Style = Record<string, unknown>;
/** buttons and fields; panels and sheets are rounder */
const CORNER = 9;
const PANEL = 14;
/** how far apart letters sit, by text size */
export const TRACK = 0.012;
/** round things this small stay round: dots, color stops, checkmarks */
const DOT = 28;

export function ledgerStyle(style: Style): Style {
  const out: Style = {};
  const side = [style.width, style.height].filter((v): v is number => typeof v === 'number');
  const dot = side.length > 0 && Math.max(...side) <= DOT;
  for (const [k, v] of Object.entries(style)) {
    if (k === 'boxShadow' || k.startsWith('shadow') || k === 'elevation') continue;
    if (k === 'fontFamily' && typeof v === 'string') out[k] = LEDGER_FONTS[v] ?? v;
    else if (/^border.*Width$/.test(k) && typeof v === 'number') out[k] = Math.min(v, 1);
    else if (/^border.*Radius$/.test(k) && typeof v === 'number' && !dot) out[k] = v >= 20 && v < 99 && !side.some((n) => n <= 100) ? PANEL : Math.min(v, CORNER);
    else if (k === 'textTransform' || k === 'letterSpacing') continue;
    else out[k] = v;
  }
  if (typeof out.fontSize === 'number') out.letterSpacing = Math.round(out.fontSize * TRACK * 100) / 100;
  return out;
}
