import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { Grain } from './Grain';
import { Bill, House, Page, Place, Plus, Receipt, Suitcase } from './Icons';
import { LIFT, Ribbon, SheetsUnder } from './Paper';
import { usePicker } from './newNotePick';
import { SheetFrame } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke, type as text } from '../theme/tokens';
import { isLedger } from '../theme/look';
import { themed } from '../theme/styles';
import { BLANK, KINDS, newForm, TEMPLATES, type Kind } from '../lib/noteForm';
import { useNotes } from '../store/notes';
import { useUI } from '../store/ui';
import { useTourTarget } from './tour';

/* "+ New": a blank note, or one of the templates. */

const close = () => usePicker.setState({ open: false });

const ICONS = { trip: Suitcase, basic: Receipt, home: House, split: Bill, itinerary: Place };

/** A new note from a template, in the open folder or the one it belongs in. */
export const makeNote = (k: Kind, folder: string | null = null) => {
  // it's kept in Docs, so that's what's behind it when it's closed
  const { home, tab, setTab } = useUI.getState();
  if (!home && tab === 'notes') setTab('docs');
  return useNotes.getState().create({ title: TEMPLATES[k].title(new Date()), folder: folder ?? TEMPLATES[k].folder, ...newForm(k) });
};

/** A clean page that's kept in Docs. */
const blankSheet = (folder: string | null = null) => useNotes.getState().create({ folder, form: BLANK });
const BLANK_NAME = 'Blank sheet';
const BLANK_SAY = 'Start with a clean page';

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
      {docs ? row(BLANK_NAME, BLANK_SAY, Page, [c.paper, c.ink], () => blankSheet(folder)) : (<>
        {row('Blank note', 'Plain ruled paper', Page, [c.paper, c.ink], () => make({ folder }))}
        <Text accessibilityRole="header" style={[styles.or, { color: c.ink }]}>Or make a doc from a template</Text>
      </>)}
      {KINDS.map((k) => row(TEMPLATES[k].name, TEMPLATES[k].say, ICONS[k], colors[k], () => { makeNote(k, folder); }))}
    </SheetFrame>
  );
}

/** What a filled-in one looks like, beside Ledger's templates. */
const SAMPLE: Record<Kind | 'blank', [string, string][]> = {
  blank: [],
  itinerary: [['9:00 am', 'Meet at the dock'], ['10:00 am', 'Ferry'], ['1:00 pm', 'Lunch'], ['3:30 pm', 'Check in'], ['7:00 pm', 'Dinner']],
  trip: [['Flights', '$480'], ['Place to stay', '$620'], ['Food', '$300'], ['Getting around', '$90']],
  split: [['Jordan', '$42.50'], ['Riley', '$38.00'], ['Alex', '$40.25'], ['Tip, 20%', '$24.15']],
  basic: [['Dec 28', 'Printing'], ['Dec 29', 'Parking'], ['Dec 30', 'Supplies']],
  home: [['Income', '$4,200'], ['Rent', '$1,650'], ['Internet', '$60'], ['Savings', '$400']],
};

function Preview({ of }: { of: Kind | 'blank' }) {
  const c = useTheme();
  const lines = SAMPLE[of];
  return (
    <View aria-hidden pointerEvents="none" style={styles.preview}>
      <SheetsUnder />
      <View style={[styles.previewPage, { backgroundColor: c.paper, borderColor: c.edge }]}>
        <Ribbon />
        <Text style={[text.title, styles.previewName, { color: c.ink, borderColor: c.ink }]}>{of === 'blank' ? BLANK_NAME : TEMPLATES[of].name}</Text>
        {Array.from({ length: 9 }, (_, i) => (
          <View key={i} style={[styles.previewLine, { borderColor: c.rule }]}>
            <Text style={[text.body, { color: c.ink }]}>{lines[i]?.[0] ?? ''}</Text><Text style={[text.body, { color: c.muted }]}>{lines[i]?.[1] ?? ''}</Text>
          </View>
        ))}
        <Grain strength={0.7} />
      </View>
    </View>
  );
}

/** Docs with nothing in it yet: a blank sheet and every template, laid over each other like sheets in a tray. */
export function TemplateStack({ wide = false }: { /** room for a page beside them */ wide?: boolean }) {
  const c = useTheme();
  const plain = isLedger();
  const [at, setAt] = useState<Kind | 'blank'>('itinerary');
  const trip = useTourTarget('docs.trip');
  const bills = useTourTarget('docs.money');
  const sheet = (k: Kind | 'blank', fill: string, on: string, first?: boolean) => {
    const { name, say } = k === 'blank' ? { name: BLANK_NAME, say: BLANK_SAY } : TEMPLATES[k];
    const Icon = k === 'blank' ? Page : ICONS[k];
    return (
      <Bouncy key={k} scaleTo={0.98} still={plain} accessibilityRole="button" accessibilityLabel={`New ${name.toLowerCase()}: ${say}`} onPress={() => (k === 'blank' ? blankSheet() : makeNote(k))}
        onHoverIn={() => setAt(k)} onFocus={() => setAt(k)}
        style={[styles.sheet, !first && styles.over, { borderColor: c.edge, backgroundColor: fill }, plain && styles.sheetPlain, plain && wide && at === k && { left: 8 }]}>
        <Grain strength={0.7} />
        <Icon size={26} color={on} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.sheetName, { color: on }]}>{name}</Text>
          <Text style={[styles.say, { color: on }]}>{say}</Text>
        </View>
        {plain ? <Plus size={22} color={on} /> : <Text style={[styles.plus, { color: on }]} aria-hidden>+</Text>}
      </Bouncy>
    );
  };
  const dark = c.mode === 'dark';
  const fills: Record<Kind | 'blank', [string, string]> = plain ? {
    blank: [c.paper, c.ink], itinerary: [c.coral, c.onCoral], trip: [c.lime, c.onLime], split: dark ? ['#0F0E0D', '#F3F0EA'] : ['#242426', '#FFFFFF'], basic: dark ? ['#4A463F', '#F3F0EA'] : ['#CFCBC2', '#1D1C1B'], home: [c.cardAlt, c.ink],
  } : { blank: [c.card, c.ink], itinerary: [c.lime, c.onLime], trip: [c.soft, c.onSoft], split: [c.coral, c.onCoral], basic: [c.violet, c.onViolet], home: [c.card, c.ink] };
  const beside = (stack: ReactNode) => (plain && wide ? <View style={styles.beside}><View style={{ flex: 1 }}>{stack}</View><Preview of={at} /></View> : stack);
  return beside(
    <View>
      {plain ? <Text accessibilityRole="header" style={[text.hero, { color: c.ink }]}>Docs & sheets</Text> : <Text accessibilityRole="header" style={[styles.pick, { color: c.ink }]}>Pick a template to start</Text>}
      <Text style={[styles.say, plain && styles.sayRoomy, { color: c.muted, marginBottom: 16 }]}>{plain ? 'Start with a blank sheet, or pick a template.' : 'Your docs will be kept here.'}</Text>
      <View>
        {sheet('blank', ...fills.blank, true)}
        <View style={styles.over}>
          {/* what the walkthrough rings: the trip sheets, without the edge tucked under the next one */}
          <View ref={trip} pointerEvents="none" style={styles.tripRing} />
          {sheet('itinerary', ...fills.itinerary, true)}
          {sheet('trip', ...fills.trip)}
        </View>
        <View ref={bills} style={styles.over}>
          {sheet('split', ...fills.split, true)}
          {sheet('basic', ...fills.basic)}
          {sheet('home', ...fills.home)}
        </View>
      </View>
    </View>,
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
  sheetPlain: { paddingHorizontal: 22, overflow: 'hidden' },
  sayRoomy: { fontSize: 17, lineHeight: 24, marginTop: 6 },
  beside: { flexDirection: 'row', alignItems: 'flex-start', gap: 36 },
  preview: { width: 430, paddingRight: LIFT, paddingBottom: LIFT, marginTop: 12 },
  previewPage: { borderWidth: stroke, borderRadius: radius.lg, paddingHorizontal: 30, paddingTop: 30, paddingBottom: 30, overflow: 'hidden' },
  previewName: { paddingBottom: 16, borderBottomWidth: 1 },
  previewLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48, borderBottomWidth: 1 },
  tripRing: { position: 'absolute', top: 0, left: 0, right: 0, bottom: TUCK + 6 },
  sheetName: { fontFamily: font.black, fontSize: 20, lineHeight: 25 },
  plus: { fontFamily: font.black, fontSize: 24, lineHeight: 28 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: stroke, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9, marginBottom: 8 },
  icon: { width: 42, height: 42, borderWidth: stroke, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: font.black, fontSize: 17, lineHeight: 22 },
  say: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  or: { fontFamily: font.black, fontSize: 16, lineHeight: 22, marginTop: 8, marginBottom: 8 },
});
