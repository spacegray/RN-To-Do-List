import { useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { linkProps } from './Links';
import { MapPin } from './Icons';
import { useTheme } from '../theme/useTheme';
import { font, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { tiles } from '../lib/stays';

const quiet = (Platform.OS === 'web' ? { draggable: false } : {}) as object;

/** A small map with the place in the middle: a pin, or a wide circle when only the area is known. */
export function StayMap({ at, near, name, height = 132 }: { at: [number, number]; near: boolean; name: string; height?: number }) {
  const c = useTheme();
  const [w, setW] = useState(0);
  return (
    <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} accessibilityRole="image" accessibilityLabel={near ? `Map of the area around ${name}` : `Map with a pin on ${name}`} style={[styles.map, { height, borderColor: c.edge, backgroundColor: c.cardAlt }]}>
      {w ? tiles(at, near ? 12 : 15, w, height).map((t) => <Image key={t.key} source={{ uri: t.url }} {...quiet} accessibilityElementsHidden style={{ position: 'absolute', left: t.left, top: t.top, width: 256, height: 256 }} />) : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
        {near ? <View style={[styles.area, { borderColor: c.violet }]}><View style={[StyleSheet.absoluteFill, { backgroundColor: c.violet, opacity: 0.22, borderRadius: 40 }]} /></View>
          : <View style={[styles.pin, { backgroundColor: c.violet }]}><MapPin size={18} color={c.onViolet} /></View>}
      </View>
      <Text {...linkProps('https://www.openstreetmap.org/copyright')} style={styles.credit}>© OpenStreetMap</Text>
    </View>
  );
}

const styles = themed({
  map: { borderWidth: stroke, borderRadius: 13, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  pin: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.35)' },
  area: { width: 76, height: 76, borderRadius: 40, borderWidth: 2 },
  // the map is always light, so its credit is too
  credit: { position: 'absolute', right: 0, bottom: 0, fontFamily: font.medium, fontSize: 11, lineHeight: 15, color: '#333333', backgroundColor: 'rgba(255,255,255,0.88)', paddingHorizontal: 6, paddingVertical: 2 },
});
