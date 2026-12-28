import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { MapPin, Page } from './Icons';
import { useTheme } from '../theme/useTheme';
import { font, line, radius, type } from '../theme/tokens';
import { themed } from '../theme/styles';
import { startOfDay } from '../lib/calendar';
import { TEMPLATES } from '../lib/noteForm';
import { shelfDocs, untilTrip } from '../lib/tripDates';
import { useNow } from '../lib/useNow';
import { useNotes } from '../store/notes';
import { useUI } from '../store/ui';

/** Under the lists on the shelf: trips to come, and the docs worked on last. */
export function ShelfDocs({ onOpen }: { onOpen?: () => void }) {
  const c = useTheme();
  const notes = useNotes((s) => s.notes);
  const today = startOfDay(useNow());
  const { trips, recent } = useMemo(() => shelfDocs(notes, today), [notes, today]);
  const open = (id: string) => { onOpen?.(); useUI.getState().setTab('docs'); useNotes.getState().open(id); };
  const row = (id: string, name: string, say: string, trip: boolean) => (
    <Bouncy key={id} accessibilityRole="button" accessibilityLabel={`Open ${name}${say ? `, ${say}` : ''}`} onPress={() => open(id)} scaleTo={0.98} style={[styles.row, { borderColor: trip ? c.edge : 'transparent', backgroundColor: trip ? c.card : 'transparent' }]}>
      <View style={[styles.icon, { borderColor: c.edge, backgroundColor: trip ? c.lime : c.card }]}>{trip ? <MapPin size={16} color={c.onLime} /> : <Page size={16} color={c.ink} />}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[styles.name, { color: c.ink }]}>{name}</Text>
        <Text numberOfLines={1} style={[styles.say, { color: c.muted }]}>{say}</Text>
      </View>
    </Bouncy>
  );
  if (!trips.length && !recent.length) return null;
  return (
    <View>
      {trips.length ? <Text accessibilityRole="header" style={[type.label, styles.section, { color: c.muted }]}>Upcoming trips</Text> : null}
      {trips.map(({ doc, form, dates }) => {
        const place = form.a[0].trim();
        const titled = doc.title.trim() && doc.title.trim() !== TEMPLATES.itinerary.name;
        return row(doc.id, titled ? doc.title.trim() : place || 'Trip itinerary', [dates ? untilTrip(dates, today) : '', form.a[1].trim() || 'No dates yet'].filter(Boolean).join(' · '), true);
      })}
      {recent.length ? <Text accessibilityRole="header" style={[type.label, styles.section, { color: c.muted }]}>Recent docs</Text> : null}
      {recent.map(({ doc, form }) => row(doc.id, doc.title.trim() || TEMPLATES[form.k].name, TEMPLATES[form.k].name === doc.title.trim() ? new Date(doc.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : TEMPLATES[form.k].name, false))}
      <Text accessibilityRole="button" onPress={() => { onOpen?.(); useUI.getState().setTab('docs'); }} style={[styles.all, { color: c.violet }]}>See all docs</Text>
    </View>
  );
}

const styles = themed({
  section: { marginTop: 18, marginBottom: 6, marginLeft: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderWidth: line(), borderRadius: radius.md, paddingHorizontal: 9, paddingVertical: 6, marginBottom: 4 },
  icon: { width: 32, height: 32, borderWidth: line(), borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  say: { fontFamily: font.medium, fontSize: 13, lineHeight: 17 },
  all: { fontFamily: font.bold, fontSize: 14, lineHeight: 19, paddingVertical: 10, paddingHorizontal: 10 },
});
