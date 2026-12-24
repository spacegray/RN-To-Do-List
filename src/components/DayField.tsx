import { Text, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { Chevron } from './Icons';
import { addDays } from '../lib/calendar';
import { themed } from '../theme/styles';
import { font, radius, stroke } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/** Phones' app: a day with arrows either side. The web has the browser's own date picker (DayField.web.tsx). */
export function DayField({ day, onDay }: { day: number; onDay: (day: number) => void }) {
  const c = useTheme();
  const key = (label: string, by: number) => (
    <Bouncy accessibilityRole="button" accessibilityLabel={label} onPress={() => onDay(addDays(day, by))} style={[styles.key, { borderColor: c.edge, backgroundColor: c.card }]}><Chevron dir={by < 0 ? 'left' : undefined} size={16} color={c.ink} /></Bouncy>
  );
  return (
    <View style={styles.row}>
      {key('Day before', -1)}
      <Text style={[styles.day, { color: c.ink }]}>{new Date(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</Text>
      {key('Day after', 1)}
    </View>
  );
}
const styles = themed({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  key: { width: 42, height: 42, borderRadius: radius.pill, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  day: { fontFamily: font.bold, fontSize: 16 },
});
