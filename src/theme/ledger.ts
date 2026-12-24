/*
 * How a style written for the Playful look becomes its Ledger version. Pure functions (tested with `node --test`):
 * thin lines, squared corners, no hard shadows, and a plainer pair of fonts.
 */

export const LEDGER_FONTS: Record<string, string> = {
  BricolageGrotesque_400Regular: 'IBMPlexSans_400Regular',
  BricolageGrotesque_500Medium: 'IBMPlexSans_400Regular',
  BricolageGrotesque_600SemiBold: 'IBMPlexSans_500Medium',
  BricolageGrotesque_700Bold: 'IBMPlexSans_500Medium',
  BricolageGrotesque_800ExtraBold: 'IBMPlexSans_600SemiBold',
  JetBrainsMono_400Regular: 'IBMPlexMono_400Regular',
  JetBrainsMono_600SemiBold: 'IBMPlexMono_600SemiBold',
};

type Style = Record<string, unknown>;
const CORNER = 8;
const PILL = 6;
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
    else if (/^border.*Radius$/.test(k) && typeof v === 'number' && !dot) out[k] = v >= 99 ? PILL : Math.min(v, CORNER);
    else out[k] = v;
  }
  return out;
}
