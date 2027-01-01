import type { ReactNode, Ref } from 'react';
import { StyleSheet, View, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient as Shade, Path, Stop } from 'react-native-svg';
import { Grain } from './Grain';
import { useUI } from '../store/ui';
import { isLedger } from '../theme/look';
import { restShadow } from '../theme/styles';
import { Charcoal, useTheme } from '../theme/useTheme';

/* What Ledger's pages are made of. In Playful these are plain boxes, or nothing. */

type Box = { ref?: Ref<ViewInstance>; style?: StyleProp<ViewStyle>; children: ReactNode };

function Dark({ ref, style, children }: Box) {
  const c = useTheme();
  const plain = isLedger();
  return (
    <View ref={ref} style={[style, { borderColor: plain ? c.bg : c.edge, backgroundColor: plain ? c.bg : c.cardAlt }, restShadow(c)]}>
      <Grain />
      {children}
    </View>
  );
}
/** The shelf beside a page: charcoal in Ledger, with everything in it drawn to suit. */
export const ShelfPanel = (p: Box) => <Charcoal.Provider value><Dark {...p} /></Charcoal.Provider>;

/** Two more sheets under a page, showing at its right and lower edges. The page goes on top, `LIFT` short of the box. */
export const LIFT = 7;
export function SheetsUnder() {
  const c = useTheme();
  const minimal = useUI((s) => s.minimal);
  if (minimal || !isLedger()) return null;
  const sheet = (by: number) => <View style={[styles.under, { top: by, left: by, right: LIFT - by, bottom: LIFT - by, backgroundColor: c.cardAlt, borderColor: c.edge }, by === LIFT ? restShadow(c) : null]} />;
  return <View aria-hidden pointerEvents="none" style={StyleSheet.absoluteFill}>{sheet(LIFT)}{sheet(LIFT / 2)}</View>;
}

/** A leather ribbon over the top edge of a page. */
export function Ribbon({ right = 30, tall = 62 }: { right?: number; tall?: number }) {
  const c = useTheme();
  const minimal = useUI((s) => s.minimal);
  if (minimal || !isLedger()) return null;
  return (
    <View aria-hidden pointerEvents="none" style={{ position: 'absolute', top: 0, right, zIndex: 3 }}>
      <Svg width={19} height={tall} viewBox={`0 0 19 ${tall}`}>
        <Defs><Shade id="ribbon" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#000" stopOpacity={0.24} /><Stop offset="0.4" stopColor="#000" stopOpacity={0} /><Stop offset="1" stopColor="#000" stopOpacity={0.24} /></Shade></Defs>
        {[c.coral, 'url(#ribbon)'].map((fill) => <Path key={fill} d={`M0 0H19V${tall}L9.500 ${tall - 10}L0 ${tall}Z`} fill={fill} />)}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ under: { position: 'absolute', borderWidth: 1, borderRadius: 14 } });
