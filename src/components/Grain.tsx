import { Platform, StyleSheet, View } from 'react-native';
import { useUI } from '../store/ui';
import { isLedger } from '../theme/look';
import { useTheme } from '../theme/useTheme';

const specks = (rgb: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='${rgb} 0 0 0 .55 -.16'/></filter><rect width='180' height='180' filter='url(#n)'/></svg>`)}")`;
const BROWN = specks('0 0 0 0 .3 0 0 0 0 .26 0 0 0 0 .2');
const PALE = specks('0 0 0 0 1 0 0 0 0 .96 0 0 0 0 .9');

/** Ledger's paper and desk have a fine grain. A small drawn tile on the web; phones' own apps go without. */
export function Grain({ strength = 1 }: { strength?: number }) {
  const c = useTheme();
  const minimal = useUI((s) => s.minimal);
  if (minimal || !isLedger() || Platform.OS !== 'web') return null;
  const dark = c.mode === 'dark';
  return <View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 'inherit', backgroundImage: dark ? PALE : BROWN, opacity: (dark ? 0.1 : 0.3) * strength } as object]} />;
}
