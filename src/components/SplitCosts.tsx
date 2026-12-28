import { useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { create } from 'zustand';
import { Bouncy } from './Bouncy';
import { SheetFrame } from './Shelf';
import { Tick } from './Travelers';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { billFrom, costsOf, isBad, money, parseAmount, payers, withText, type NoteForm } from '../lib/noteForm';
import { useNotes } from '../store/notes';
import { useUI } from '../store/ui';

/* From an itinerary to a split bill: pick what goes along, change any amount, and a new bill is filled in with it. */

type Trip = { note: string; title: string; folder: string | null; form: NoteForm };
const useSplit = create<{ trip: Trip | null }>()(() => ({ trip: null }));
export const splitCosts = (trip: Trip) => useSplit.setState({ trip });
const close = () => useSplit.setState({ trip: null });

const typed = (cents: number) => (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));

function Sheet({ trip }: { trip: Trip }) {
  const c = useTheme();
  const [people, setPeople] = useState(() => payers(trip.form).map((p) => ({ ...p, on: true })));
  const [costs, setCosts] = useState(() => costsOf(trip.form).map((x) => ({ ...x, amount: typed(x.cents), on: true })));
  const chosen = costs.filter((x) => x.on).map((x) => ({ name: x.name, cents: Math.max(0, Math.round((parseAmount(x.amount) ?? 0) * 100)) }));
  const who = people.filter((p) => p.on);
  const total = chosen.reduce((s, x) => s + x.cents, 0);
  const bad = costs.some((x) => x.on && isBad(x.amount));
  const make = () => {
    if (!who.length || bad) return;
    const { create: add, open } = useNotes.getState();
    const name = trip.title.trim() || 'Trip';
    close();
    add({ title: `${name}: shared costs`, folder: trip.folder, ...withText(billFrom(name, who, chosen.filter((x) => x.cents > 0))) });
    useUI.getState().showToast({ message: 'New bill made. Your itinerary is unchanged.', action: { label: 'Back to it', run: () => open(trip.note) } });
  };
  return (
    <SheetFrame title="Split trip costs" onClose={close}>
      <Text style={[styles.say, { color: c.muted }]}>This fills in a new Split a bill. Untick anything you want to leave out.</Text>
      <Text accessibilityRole="header" style={[styles.head, { color: c.ink }]}>People</Text>
      <View style={styles.people}>
        {people.map((p, i) => <Tick key={i} on={p.on} label={p.name} onPress={() => setPeople(people.map((x, n) => (n === i ? { ...x, on: !x.on } : x)))} />)}
      </View>
      {people.length === 1 ? <Text style={[styles.say, { color: c.muted }]}>{"You can add friends on the bill, or under Who's going in the itinerary."}</Text> : null}
      <Text accessibilityRole="header" style={[styles.head, { color: c.ink }]}>Costs</Text>
      {costs.map((x, i) => (
        <View key={x.id} style={styles.cost}>
          <View style={{ flex: 1, minWidth: 0 }}><Tick on={x.on} label={x.name} say={`Day ${Number(x.id.split('.')[0]) + 1}`} onPress={() => setCosts(costs.map((y, n) => (n === i ? { ...y, on: !y.on } : y)))} /></View>
          <TextInput value={x.amount} onChangeText={(amount) => setCosts(costs.map((y, n) => (n === i ? { ...y, amount: amount.slice(0, 20) } : y)))} inputMode="decimal" accessibilityLabel={`Amount, ${x.name}`} aria-invalid={isBad(x.amount)}
            placeholder="0" placeholderTextColor={c.muted} style={[styles.amount, { color: c.ink, opacity: x.on ? 1 : 0.45, borderColor: isBad(x.amount) ? c.danger : c.edge, backgroundColor: c.card }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
        </View>
      ))}
      {costs.length ? null : <Text style={[styles.say, { color: c.muted }]}>No costs yet. Tap + Cost under a plan to add one, or start the bill now and type the total there.</Text>}
      <View style={[styles.total, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Text style={[styles.totalText, { color: c.ink, flex: 1 }]}>{bad ? 'Check the amount in red' : who.length > 1 && total ? `About ${money(Math.round(total / who.length))} each` : 'Total'}</Text>
        <Text style={[styles.totalText, { color: c.ink }]}>{money(total)}</Text>
      </View>
      <Bouncy accessibilityRole="button" aria-disabled={!who.length || bad} onPress={make} style={[styles.go, { borderColor: c.edge, backgroundColor: c.lime, opacity: !who.length || bad ? 0.5 : 1 }]}><Text style={[styles.totalText, { color: c.onLime }]}>Make the bill</Text></Bouncy>
      <Text style={[styles.say, { color: c.muted, marginTop: 8 }]}>{"It starts as an even split, and you can change it there. Later changes to the itinerary don't change the bill."}</Text>
    </SheetFrame>
  );
}

/** Rendered once at the app root, above the note editor. */
export function SplitCostsHost() {
  const trip = useSplit((s) => s.trip);
  return trip ? <Sheet trip={trip} /> : null;
}

const styles = themed({
  say: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  head: { fontFamily: font.black, fontSize: 17, lineHeight: 22, marginTop: 14, marginBottom: 2 },
  people: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  cost: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  amount: { width: 100, height: 46, borderWidth: stroke, borderRadius: 13, paddingHorizontal: 9, paddingVertical: 0, textAlign: 'right', fontFamily: font.mono, fontSize: 16 },
  total: { flexDirection: 'row', borderWidth: stroke, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, marginTop: 14, marginBottom: 10 },
  totalText: { fontFamily: font.black, fontSize: 17, lineHeight: 22 },
  go: { minHeight: 50, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
