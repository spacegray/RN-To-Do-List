import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { addIdea, choices, nearWhat, SAMPLES, SHOWN } from '../lib/ideas';
import { money, setAbout, setStays, type NoteForm } from '../lib/noteForm';
import { parseStay } from '../lib/stays';

/* "Plan for me" on a day of an itinerary: three things to do near where they're staying, and the one they pick fills in a plan. */

/** Shown only in test versions, with made-up ideas, until a real source is connected. */
export const ideasOn = process.env.EXPO_PUBLIC_TRIP_IDEAS === 'sample';

export function TripIdeas({ form, day, change, onClose }: { form: NoteForm; day: number; change: (to: (f: NoteForm) => NoteForm) => void; onClose: () => void }) {
  const c = useTheme();
  const near = nearWhat(form);
  const [asking, setAsking] = useState(!near.city || !near.stay);
  const [city, setCity] = useState(near.city);
  const [stay, setStay] = useState(near.stay);
  const [from, setFrom] = useState(0);
  const ready = !!city.trim() && !!stay.trim();
  const look = () => {
    if (!ready) return;
    change((f) => {
      const had = nearWhat(f);
      const named = city.trim() === had.city ? f : setAbout(f, 0, city.trim());
      const place = had.stay ? null : parseStay(stay);
      return place ? setStays(named, [...(named.stay ?? []), place]) : named;
    });
    setAsking(false);
  };
  const shown = choices(SAMPLES, form, from);
  const box = (label: string, value: string, set: (v: string) => void, hint: string) => (
    <View style={styles.field}>
      <Text style={[styles.label, { color: c.muted }]}>{label}</Text>
      <TextInput value={value} onChangeText={set} maxLength={200} accessibilityLabel={label} placeholder={hint} placeholderTextColor={c.muted} returnKeyType="done" onSubmitEditing={look}
        style={[styles.input, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
    </View>
  );
  const link = (label: string, run: () => void) => <Pressable accessibilityRole="button" onPress={run} style={styles.link}><Text style={[styles.linkText, { color: c.ink }]}>{label}</Text></Pressable>;

  return (
    <View style={[styles.box, { borderColor: c.edge, backgroundColor: c.bg }]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{asking ? 'Where should we look?' : `Pick one for day ${day + 1}`}</Text>
        {link('Close', onClose)}
      </View>
      {asking ? (<>
        <Text style={[styles.small, { color: c.muted }]}>Add the city and where you’re staying, and we’ll suggest things to do nearby.</Text>
        <View style={styles.cards}>{box('City', city, setCity, 'Phuket, Thailand')}{near.stay ? null : box('Hotel or address', stay, setStay, 'Name or street address')}</View>
        <Bouncy accessibilityRole="button" aria-disabled={!ready} onPress={look} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.lime, opacity: ready ? 1 : 0.5 }]}><Text style={[styles.pillText, { color: c.onLime }]}>Find things to do</Text></Bouncy>
      </>) : (<>
        <Text style={[styles.small, { color: c.muted }]}>{`Sample ideas, not real places yet. Near ${near.stay || near.city}, 4 stars and up.`}</Text>
        <View style={styles.cards}>
          {shown.map((i) => (
            <View key={i.name} style={[styles.card, { borderColor: c.edge, backgroundColor: c.card }]}>
              <Text style={[styles.name, { color: c.ink }]}>{i.name}</Text>
              <Text accessibilityLabel={`${i.rating} out of 5 stars`} style={[styles.facts, { color: c.ink }]}>{`★ ${i.rating.toFixed(1)}  ·  ${i.time}  ·  ${i.cost ? money(Number(i.cost) * 100) : 'Free'}`}</Text>
              <Text style={[styles.small, { color: c.muted, flexGrow: 1 }]}>{i.why}</Text>
              <Bouncy accessibilityRole="button" accessibilityLabel={`Add ${i.name} to day ${day + 1}`} onPress={() => { change((f) => addIdea(f, day, i)); onClose(); }} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.lime }]}><Text style={[styles.pillText, { color: c.onLime }]}>Choose</Text></Bouncy>
            </View>
          ))}
        </View>
        <View style={styles.links}>{link('Show others', () => setFrom(from + SHOWN))}{link('Change the place', () => setAsking(true))}</View>
      </>)}
    </View>
  );
}

const styles = themed({
  box: { borderWidth: stroke, borderRadius: radius.md, padding: 12, marginTop: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: font.black, fontSize: 17, lineHeight: 22, flexShrink: 1 },
  small: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  label: { fontFamily: font.bold, fontSize: 13, lineHeight: 18 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  card: { flexGrow: 1, flexBasis: 150, borderWidth: stroke, borderRadius: radius.md, padding: 12, gap: 4 },
  name: { fontFamily: font.black, fontSize: 16, lineHeight: 21 },
  facts: { fontFamily: font.bold, fontSize: 14, lineHeight: 19 },
  field: { flexGrow: 1, flexBasis: 200 },
  input: { height: 46, borderWidth: stroke, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 0, fontFamily: font.medium, fontSize: 16 },
  pill: { minHeight: minTap, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 6 },
  pillText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  link: { minHeight: minTap, justifyContent: 'center' },
  linkText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, textDecorationLine: 'underline' },
});
