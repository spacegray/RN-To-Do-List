import { Text, View } from 'react-native';
import { create } from 'zustand';
import { Bouncy } from './Bouncy';
import { Bill, House, Page, Place, Receipt, Suitcase } from './Icons';
import { SheetFrame } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { KINDS, newForm, TEMPLATES, type Kind } from '../lib/noteForm';
import { useNotes } from '../store/notes';

/* "+ New": a blank note, or one of the templates. */

const usePicker = create<{ open: boolean; folder: string | null }>()(() => ({ open: false, folder: null }));
/** With a folder open, the new note goes in it; otherwise a template goes where it belongs. */
export const pickNewNote = (folder: string | null = null) => usePicker.setState({ open: true, folder });
const close = () => usePicker.setState({ open: false });

const ICONS = { trip: Suitcase, basic: Receipt, home: House, split: Bill, itinerary: Place };

/** A new note from a template, in the open folder or the one it belongs in. */
export const makeNote = (k: Kind, folder: string | null = null) =>
  useNotes.getState().create({ title: TEMPLATES[k].title(new Date()), folder: folder ?? TEMPLATES[k].folder, ...newForm(k) });

function Choices() {
  const c = useTheme();
  const colors: Record<Kind, [string, string]> = { trip: [c.lime, c.onLime], basic: [c.pink, c.onPink], home: [c.violet, c.onViolet], split: [c.coral, c.onCoral], itinerary: [c.lime, c.onLime] };
  const row = (name: string, say: string, Icon: typeof Page, [fill, on]: [string, string], start: () => void) => (
    <Bouncy key={name} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${name}: ${say}`} onPress={() => { close(); start(); }} style={[styles.row, { borderColor: c.edge, backgroundColor: c.card }]}>
      <View style={[styles.icon, { borderColor: c.edge, backgroundColor: fill }]}><Icon size={22} color={on} /></View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.name, { color: c.ink }]}>{name}</Text>
        <Text style={[styles.say, { color: c.muted }]}>{say}</Text>
      </View>
    </Bouncy>
  );
  const folder = usePicker((s) => s.folder);
  const { create: make } = useNotes.getState();
  return (
    <SheetFrame title="New note" onClose={close}>
      {row('Blank note', 'Plain ruled paper', Page, [c.paper, c.ink], () => make({ folder }))}
      <Text accessibilityRole="header" style={[styles.or, { color: c.ink }]}>Or start from a template</Text>
      {KINDS.map((k) => row(TEMPLATES[k].name, TEMPLATES[k].say, ICONS[k], colors[k], () => { makeNote(k, folder); }))}
    </SheetFrame>
  );
}

/** Rendered once at the app root. */
export function NewNoteHost() {
  return usePicker((s) => s.open) ? <Choices /> : null;
}

const styles = themed({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: stroke, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 8 },
  icon: { width: 42, height: 42, borderWidth: stroke, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: font.black, fontSize: 17, lineHeight: 22 },
  say: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  or: { fontFamily: font.black, fontSize: 16, lineHeight: 22, marginTop: 8, marginBottom: 8 },
});
