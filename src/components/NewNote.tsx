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
import { useUI } from '../store/ui';
import { useTourTarget } from './tour';

/* "+ New": a blank note, or one of the templates. */

const usePicker = create<{ open: boolean; folder: string | null; docs: boolean }>()(() => ({ open: false, folder: null, docs: false }));
/** With a folder open, the new note goes in it; otherwise a template goes where it belongs. */
export const pickNewNote = (folder: string | null = null, docs = false) => usePicker.setState({ open: true, folder, docs });
const close = () => usePicker.setState({ open: false });

const ICONS = { trip: Suitcase, basic: Receipt, home: House, split: Bill, itinerary: Place };

/** A new note from a template, in the open folder or the one it belongs in. */
export const makeNote = (k: Kind, folder: string | null = null) => {
  // it's kept in Docs, so that's what's behind it when it's closed
  const { home, tab, setTab } = useUI.getState();
  if (!home && tab === 'notes') setTab('docs');
  return useNotes.getState().create({ title: TEMPLATES[k].title(new Date()), folder: folder ?? TEMPLATES[k].folder, ...newForm(k) });
};

function Choices() {
  const c = useTheme();
  const colors: Record<Kind, [string, string]> = { trip: [c.lime, c.onLime], basic: [c.soft, c.onSoft], home: [c.violet, c.onViolet], split: [c.coral, c.onCoral], itinerary: [c.lime, c.onLime] };
  const row = (name: string, say: string, Icon: typeof Page, [fill, on]: [string, string], start: () => void) => (
    <Bouncy key={name} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${name}: ${say}`} onPress={() => { close(); start(); }} style={[styles.row, { borderColor: c.edge, backgroundColor: c.card }]}>
      <View style={[styles.icon, { borderColor: c.edge, backgroundColor: fill }]}><Icon size={22} color={on} /></View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.name, { color: c.ink }]}>{name}</Text>
        <Text style={[styles.say, { color: c.muted }]}>{say}</Text>
      </View>
    </Bouncy>
  );
  const { folder, docs } = usePicker();
  const { create: make } = useNotes.getState();
  return (
    <SheetFrame title={docs ? 'New doc' : 'New note'} onClose={close}>
      {docs ? null : (<>
        {row('Blank note', 'Plain ruled paper', Page, [c.paper, c.ink], () => make({ folder }))}
        <Text accessibilityRole="header" style={[styles.or, { color: c.ink }]}>Or make a doc from a template</Text>
      </>)}
      {KINDS.map((k) => row(TEMPLATES[k].name, TEMPLATES[k].say, ICONS[k], colors[k], () => { makeNote(k, folder); }))}
    </SheetFrame>
  );
}

/** Docs with nothing in it yet: every template, laid over each other like sheets in a tray. */
export function TemplateStack() {
  const c = useTheme();
  const all = useTourTarget('docs.stack');
  const trip = useTourTarget('docs.trip');
  const bills = useTourTarget('docs.money');
  const sheet = (k: Kind, fill: string, on: string, first?: boolean) => {
    const { name, say } = TEMPLATES[k];
    const Icon = ICONS[k];
    return (
      <Bouncy key={k} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`New ${name.toLowerCase()}: ${say}`} onPress={() => makeNote(k)}
        style={[styles.sheet, !first && styles.over, { borderColor: c.edge, backgroundColor: fill }]}>
        <Icon size={26} color={on} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.sheetName, { color: on }]}>{name}</Text>
          <Text style={[styles.say, { color: on }]}>{say}</Text>
        </View>
        <Text style={[styles.plus, { color: on }]} aria-hidden>+</Text>
      </Bouncy>
    );
  };
  return (
    <View>
      <Text accessibilityRole="header" style={[styles.pick, { color: c.ink }]}>Pick a template to start</Text>
      <Text style={[styles.say, { color: c.muted, marginBottom: 16 }]}>Your docs will be kept here.</Text>
      <View ref={all}>
        <View>
          {/* what the walkthrough rings: the trip sheets, without the edge tucked under the next one */}
          <View ref={trip} pointerEvents="none" style={styles.tripRing} />
          {sheet('itinerary', c.lime, c.onLime, true)}
          {sheet('trip', c.soft, c.onSoft)}
        </View>
        <View ref={bills} style={styles.over}>
          {sheet('split', c.coral, c.onCoral, true)}
          {sheet('basic', c.violet, c.onViolet)}
          {sheet('home', c.card, c.ink)}
        </View>
      </View>
    </View>
  );
}

/** Rendered once at the app root. */
export function NewNoteHost() {
  return usePicker((s) => s.open) ? <Choices /> : null;
}

/** How far each sheet in the stack slides under the next. */
const TUCK = 26;

const styles = themed({
  pick: { fontFamily: font.black, fontSize: 22, lineHeight: 28 },
  sheet: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, minHeight: 104, borderWidth: stroke, borderRadius: radius.lg, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 38, boxShadow: '0px -3px 10px rgba(17,17,17,0.08)' },
  over: { marginTop: -TUCK },
  tripRing: { position: 'absolute', top: 0, left: 0, right: 0, bottom: TUCK + 6 },
  sheetName: { fontFamily: font.black, fontSize: 20, lineHeight: 25 },
  plus: { fontFamily: font.black, fontSize: 24, lineHeight: 28 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: stroke, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 8 },
  icon: { width: 42, height: 42, borderWidth: stroke, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: font.black, fontSize: 17, lineHeight: 22 },
  say: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  or: { fontFamily: font.black, fontSize: 16, lineHeight: 22, marginTop: 8, marginBottom: 8 },
});
