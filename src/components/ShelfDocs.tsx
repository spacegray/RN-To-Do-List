import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { Folder, Lock, MapPin, Page } from './Icons';
import { useTheme } from '../theme/useTheme';
import { font, line, radius, type } from '../theme/tokens';
import { themed } from '../theme/styles';
import { isLedger } from '../theme/look';
import { startOfDay } from '../lib/calendar';
import { isBlank, isSheet, readForm, TEMPLATES } from '../lib/noteForm';
import { recentFiles, shelfDocs, untilTrip } from '../lib/tripDates';
import { useNow } from '../lib/useNow';
import { useNotes } from '../store/notes';
import { useUI } from '../store/ui';

/** Under the lists on the shelf: trips to come, and the docs worked on last. */
export function ShelfDocs({ onOpen }: { onOpen?: () => void }) {
  const c = useTheme();
  const notes = useNotes((s) => s.notes);
  const today = startOfDay(useNow());
  const { trips, recent } = useMemo(() => shelfDocs(notes, today), [notes, today]);
  const files = useMemo(() => (isLedger() ? recentFiles(notes, trips.map((t) => t.doc.id)) : []), [notes, trips]); // Ledger's shelf lists notes here too
  const open = (id: string, tab: 'docs' | 'notes' = 'docs') => { onOpen?.(); useUI.getState().setTab(tab); useNotes.getState().open(id); };
  const row = (id: string, name: string, say: string, trip: boolean) => (
    <Bouncy key={id} accessibilityRole="button" accessibilityLabel={`Open ${name}${say ? `, ${say}` : ''}`} onPress={() => open(id)} scaleTo={0.98} style={[styles.row, { borderColor: trip ? c.edge : 'transparent', backgroundColor: trip ? c.card : 'transparent' }]}>
      <View style={[styles.icon, { borderColor: c.edge, backgroundColor: trip ? c.lime : c.card }]}>{trip ? <MapPin size={16} color={c.onLime} /> : <Page size={16} color={c.ink} />}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[styles.name, { color: c.ink }]}>{name}</Text>
        <Text numberOfLines={1} style={[styles.say, { color: c.muted }]}>{say}</Text>
      </View>
    </Bouncy>
  );
  const edited = (at: number) => { const d = Math.round((today - startOfDay(at)) / 86400000); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const file = (n: (typeof notes)[number]) => {
    const sheet = isSheet(n);
    const form = n.form ? readForm(n.form, n.body) : null;
    const Icon = n.locked ? Lock : sheet ? Folder : Page;
    const name = n.title.trim() || 'Untitled';
    const say = `${form ? TEMPLATES[form.k].name : isBlank(n.form) ? 'Blank sheet' : 'Note'}, ${edited(n.updatedAt)}`;
    return (
      <Bouncy key={n.id} accessibilityRole="button" accessibilityLabel={`Open ${name}, ${say}`} onPress={() => open(n.id, sheet ? 'docs' : 'notes')} scaleTo={0.98} style={[styles.file, { borderColor: c.rule }]}>
        <Icon size={20} color={c.violet} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[styles.name, { color: c.ink }]}>{name}</Text>
          <Text numberOfLines={1} style={[styles.say, { color: c.muted }]}>{say}</Text>
        </View>
      </Bouncy>
    );
  };
  if (!trips.length && !recent.length && !files.length) return null;
  return (
    <View>
      {trips.length ? <Text accessibilityRole="header" style={[type.label, styles.section, { color: c.muted }]}>Upcoming trips</Text> : null}
      {trips.map(({ doc, form, dates }) => {
        const place = form.a[0].trim();
        const titled = doc.title.trim() && doc.title.trim() !== TEMPLATES.itinerary.name;
        return row(doc.id, titled ? doc.title.trim() : place || 'Trip itinerary', [dates ? untilTrip(dates, today) : '', form.a[1].trim() || 'No dates yet'].filter(Boolean).join(' · '), true);
      })}
      {files.length ? <Text accessibilityRole="header" style={[type.label, styles.section, { color: c.muted }]}>Recent</Text> : null}
      {files.map(file)}
      {isLedger() ? null : recent.length ? <Text accessibilityRole="header" style={[type.label, styles.section, { color: c.muted }]}>Recent docs</Text> : null}
      {isLedger() ? null : recent.map(({ doc, form }) => row(doc.id, doc.title.trim() || TEMPLATES[form.k].name, TEMPLATES[form.k].name === doc.title.trim() ? new Date(doc.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : TEMPLATES[form.k].name, false))}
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
  file: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, borderBottomWidth: 1, paddingVertical: 6, paddingHorizontal: 2 },
  all: { fontFamily: font.bold, fontSize: 14, lineHeight: 19, paddingVertical: 10, paddingHorizontal: 10 },
});
