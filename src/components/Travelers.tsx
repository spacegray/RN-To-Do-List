import { useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { Check, Chevron, Close } from './Icons';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { setWho, type NoteForm } from '../lib/noteForm';
import { addPerson, alone, going, hasTravel, insertPerson, MAX_PEOPLE, MODES, newTravel, personName, removePerson, sameTravel, setMode, setPerson, setTravel, travelText, WAYS, type Travel, type Who } from '../lib/travelers';
import { useUI } from '../store/ui';

/* Who's going on a trip, and how each of them gets there. Everything is saved as it's typed. */

const web = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;
type Change = (to: (w: Who) => Who) => void;

function Box({ value, onChange, label, hint, slim, email }: { value: string; onChange: (v: string) => void; label: string; hint: string; slim?: boolean; email?: boolean }) {
  const c = useTheme();
  return (
    <TextInput value={value} onChangeText={onChange} accessibilityLabel={label} placeholder={hint} placeholderTextColor={c.muted} autoComplete="off"
      inputMode={email ? 'email' : 'text'} autoCapitalize={email ? 'none' : undefined} autoCorrect={email ? false : undefined} spellCheck={email ? false : undefined}
      style={[styles.input, slim && { height: minTap }, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, web]} />
  );
}

/** A square to tick, with words beside it. */
export function Tick({ on, label, say, onPress, name }: { on: boolean; label: string; say?: string; onPress: () => void; name?: string }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={name ?? label} onPress={onPress} style={styles.tickRow}>
      <View style={[styles.tick, { borderColor: c.edge, backgroundColor: on ? c.violet : c.card }]}>{on ? <Check size={16} color={c.onViolet} /> : null}</View>
      <View style={{ flexShrink: 1 }}>
        <Text style={[styles.tickText, { color: c.ink }]}>{label}</Text>
        {say ? <Text style={[styles.small, { color: c.muted }]}>{say}</Text> : null}
      </View>
    </Pressable>
  );
}

function TravelBoxes({ who, at, change, done }: { who: Who; at: number; change: Change; done: () => void }) {
  const c = useTheme();
  const people = going(who);
  const mine = people[at].t ?? newTravel();
  const others = people.map((_, i) => i).filter((i) => i !== at);
  // whoever already has the very same travel starts out ticked, so a change here reaches them too
  const [same, setSame] = useState(() => (hasTravel(people[at].t) ? others.filter((i) => sameTravel(people[i].t, people[at].t)) : []));
  /** what the others had before they were ticked, to give back */
  const had = useRef(new Map<number, Travel | null>());
  const set = (patch: Partial<Travel>) => change((w) => setTravel(w, [at, ...same], { ...(w.p[at].t ?? newTravel()), ...patch }));
  const tick = (list: number[], on: boolean) => {
    const turn = list.filter((i) => same.includes(i) !== on);
    if (on) for (const i of turn) had.current.set(i, who.p[i].t);
    change((w) => (on ? setTravel(w, turn, w.p[at].t ?? newTravel()) : turn.reduce((x, i) => setTravel(x, [i], had.current.get(i) ?? null), w)));
    setSame((s) => (on ? [...s, ...turn] : s.filter((i) => !turn.includes(i))));
  };
  const all = others.length > 0 && others.every((i) => same.includes(i));
  return (
    <View style={styles.edit}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Kind of travel" style={styles.ways}>
        {WAYS.map((w) => (
          <Bouncy key={w} accessibilityRole="radio" aria-checked={mine.w === w} accessibilityLabel={w} onPress={() => set({ w })} scaleTo={0.96} style={[styles.way, { borderColor: c.edge, backgroundColor: mine.w === w ? c.violet : c.card }]}>
            <Text style={[styles.wayText, { color: mine.w === w ? c.onViolet : c.ink }]}>{w}</Text>
          </Bouncy>
        ))}
      </View>
      <Box slim value={mine.no} onChange={(no) => set({ no })} label="Number or company" hint={mine.w === 'Flight' ? 'Flight number or airline' : 'Number or company'} />
      <Box slim value={mine.way} onChange={(way) => set({ way })} label="From and to" hint="From and to" />
      <Box slim value={mine.at} onChange={(v) => set({ at: v })} label="Date and time" hint="Date and time" />
      <Box slim value={mine.code} onChange={(code) => set({ code })} label="Booking code" hint="Booking code (kept out of exports)" />
      {others.length ? (
        <View style={[styles.same, { borderColor: c.edge, backgroundColor: c.bg }]}>
          {others.length > 1 ? (<>
            <Tick on={all} label="Same travel for everyone" onPress={() => tick(others, !all)} />
            <View style={styles.some}>{others.map((i) => <Tick key={i} on={same.includes(i)} label={personName(people[i], i)} name={`Same travel for ${personName(people[i], i)}`} onPress={() => tick([i], !same.includes(i))} />)}</View>
          </>) : <Tick on={all} label={`Same travel for ${personName(people[others[0]], others[0])}`} onPress={() => tick(others, !all)} />}
        </View>
      ) : null}
      <View style={styles.row}>
        <Bouncy accessibilityRole="button" onPress={done} style={[styles.pill, { flex: 1, borderColor: c.edge, backgroundColor: c.lime }]}><Text style={[styles.wayText, { color: c.onLime }]}>Done</Text></Bouncy>
        {people[at].t ? <Bouncy accessibilityRole="button" accessibilityLabel={`Remove travel for ${personName(people[at], at)}`} onPress={() => { change((w) => setTravel(w, [at], null)); done(); }} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}><Text style={[styles.wayText, { color: c.ink }]}>Remove</Text></Bouncy> : null}
      </View>
    </View>
  );
}

export function Travelers({ form, onChange }: { form: NoteForm; /** changes the form as it is by then */ onChange: (to: (f: NoteForm) => NoteForm) => void }) {
  const c = useTheme();
  const who = form.who ?? alone();
  const people = going(who);
  const [pick, setPick] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const change: Change = (to) => onChange((f) => setWho(f, to(f.who ?? alone())));
  // someone else's device may have taken the person away meanwhile
  const editing = open != null && open < people.length ? open : null;
  const fills = [c.lime, c.soft, c.coral, c.violet];
  const inks = [c.onLime, c.onSoft, c.onCoral, c.onViolet];
  const mode = MODES.find(([m]) => m === who.m)![1];
  const drop = (i: number) => {
    const p = who.p[i];
    setOpen(null);
    change((w) => removePerson(w, i));
    if (p.n.trim() || p.e.trim() || p.t) useUI.getState().showToast({ message: `${personName(p, i)} removed`, action: { label: 'Undo', run: () => change((w) => insertPerson(w, i, p)) } });
  };
  return (
    <View style={[styles.card, { borderColor: c.edge, backgroundColor: c.bg }]}>
      <Text style={[styles.small, { color: c.muted }]}>{"Who's going?"}</Text>
      <Bouncy accessibilityRole="button" accessibilityLabel={`Who's going? ${mode}`} aria-expanded={pick} onPress={() => setPick(!pick)} scaleTo={0.99} style={[styles.menu, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Text style={[styles.menuText, { color: c.ink, flex: 1 }]}>{mode}</Text>
        <View style={{ transform: [{ rotate: pick ? '-90deg' : '90deg' }] }}><Chevron size={18} color={c.ink} /></View>
      </Bouncy>
      {pick ? (
        <View accessibilityRole="radiogroup" accessibilityLabel="Who's going?" style={[styles.choices, { borderColor: c.edge, backgroundColor: c.card }]}>
          {MODES.map(([m, label]) => (
            <Pressable key={m} accessibilityRole="radio" aria-checked={who.m === m} accessibilityLabel={label} onPress={() => { setPick(false); setOpen(null); change((w) => setMode(w, m)); }} style={[styles.choice, who.m === m && { backgroundColor: c.lime }]}>
              <Text style={[styles.menuText, { color: who.m === m ? c.onLime : c.ink }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {people.map((p, i) => (
        <View key={i} style={[styles.person, i > 0 && { borderTopWidth: 1, borderColor: c.rule }]}>
          <View style={styles.row}>
            <View style={[styles.face, { borderColor: c.edge, backgroundColor: fills[i % 4] }]}><Text style={[styles.faceText, { color: inks[i % 4] }]}>{[...personName(p, i)][0].toUpperCase()}</Text></View>
            <View style={{ flex: 1, minWidth: 0 }}><Box value={p.n} onChange={(v) => change((w) => setPerson(w, i, 'n', v))} label={i ? `Name, traveler ${i + 1}` : 'Your name'} hint={i ? 'Name' : 'Your name'} /></View>
            {i && who.m === 'group' && people.length > 2 ? <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${personName(p, i)}`} onPress={() => drop(i)} style={styles.x}><Close size={13} color={c.muted} /></Pressable> : null}
          </View>
          <View style={styles.under}>
            {i ? <Box slim email value={p.e} onChange={(v) => change((w) => setPerson(w, i, 'e', v))} label={`Email, ${personName(p, i)}`} hint="Email (optional)" /> : null}
            {editing === i ? <TravelBoxes key={i} who={who} at={i} change={change} done={() => setOpen(null)} /> : hasTravel(p.t) ? (
              <Bouncy accessibilityRole="button" accessibilityLabel={`Edit travel for ${personName(p, i)}: ${travelText(p.t)}`} onPress={() => setOpen(i)} scaleTo={0.99} style={[styles.ticket, { borderColor: c.edge, backgroundColor: c.soft }]}>
                <Text style={[styles.tickText, { color: c.onSoft, flex: 1 }]}>{travelText(p.t)}</Text>
                <Text style={[styles.tickText, { color: c.onSoft, textDecorationLine: 'underline' }]}>Edit</Text>
              </Bouncy>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={`Add travel for ${personName(p, i)}`} onPress={() => setOpen(i)} style={styles.quiet}><Text style={[styles.tickText, { color: c.ink, textDecorationLine: 'underline' }]}>+ Add travel</Text></Pressable>
            )}
          </View>
        </View>
      ))}
      {who.m === 'group' && people.length < MAX_PEOPLE ? (
        <Bouncy accessibilityRole="button" accessibilityLabel="Add a traveler" onPress={() => change(addPerson)} scaleTo={0.98} style={[styles.add, { borderColor: c.edge }]}><Text style={[styles.wayText, { color: c.ink }]}>+ Add a traveler</Text></Bouncy>
      ) : null}
    </View>
  );
}

const styles = themed({
  card: { borderWidth: stroke, borderRadius: radius.md, padding: 12, marginBottom: 12 },
  small: { fontFamily: font.bold, fontSize: 13, lineHeight: 18 },
  menu: { flexDirection: 'row', alignItems: 'center', height: 46, borderWidth: stroke, borderRadius: 13, paddingHorizontal: 12, marginTop: 4 },
  menuText: { fontFamily: font.bold, fontSize: 16, lineHeight: 21 },
  choices: { borderWidth: stroke, borderRadius: 13, overflow: 'hidden', marginTop: 6 },
  choice: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 12 },
  person: { paddingTop: 10, paddingBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  under: { marginLeft: 42, gap: 6, marginTop: 6 },
  face: { width: 34, height: 34, borderWidth: stroke, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  faceText: { fontFamily: font.black, fontSize: 15, lineHeight: 19 },
  // 16px or more, or iPhones zoom the page when a box is tapped
  input: { height: 46, width: '100%', borderWidth: stroke, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 0, fontFamily: font.medium, fontSize: 16 },
  x: { width: 28, height: 44, alignItems: 'center', justifyContent: 'center' },
  ticket: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: stroke, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 10 },
  quiet: { minHeight: minTap, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 12 },
  edit: { gap: 6 },
  ways: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  way: { flexGrow: 1, flexBasis: '30%', minHeight: minTap, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  wayText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  same: { borderWidth: stroke, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 2 },
  some: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, paddingLeft: 34 },
  pill: { minHeight: 46, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  tickRow: { minHeight: minTap, flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
  tick: { width: 26, height: 26, borderWidth: stroke, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  tickText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  add: { minHeight: minTap, borderWidth: stroke, borderStyle: 'dashed', borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
});
