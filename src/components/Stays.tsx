import { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { Close } from './Icons';
import { linkProps } from './Links';
import { PhotoSpot, type Places } from './PhotoSpots';
import { StayMap } from './StayMap';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { siteName } from '../lib/links';
import { setStays, type NoteForm } from '../lib/noteForm';
import { arrange, photosWith, photosWithout } from '../lib/photos';
import { useNotes } from '../store/notes';
import { directions, mapQueries, MAX_STAYS, parseStay, STAY_TYPES, stayName, tidyStay, type Stay } from '../lib/stays';
import { findStay, noDetails, readBooking } from '../store/stays';
import { useUI } from '../store/ui';

/* Where a trip's people sleep: type a place or paste a booking link, and it gets its kind, its name and a small map. */

const web = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

/** The picture, unless its site won't hand it over. */
export function StayPicture({ url }: { url: string }) {
  const c = useTheme();
  const [ok, setOk] = useState(true);
  if (!url || !ok) return null;
  // the other site isn't told which page is asking
  return <Image source={{ uri: url }} {...(Platform.OS === 'web' ? ({ referrerPolicy: 'no-referrer' } as object) : null)} onError={() => setOk(false)} accessibilityElementsHidden resizeMode="cover" style={[styles.picture, { borderColor: c.edge }]} />;
}

function Field({ label, value, onChange, hint, onGo }: { label: string; value: string; onChange: (v: string) => void; hint: string; onGo?: () => void }) {
  const c = useTheme();
  return (
    <TextInput value={value} onChangeText={onChange} onSubmitEditing={onGo} accessibilityLabel={label} placeholder={hint} placeholderTextColor={c.muted} autoComplete="off" returnKeyType={onGo ? 'done' : undefined}
      style={[styles.input, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, web]} />
  );
}

export function Stays({ form, onChange, places, open, onClose }: { form: NoteForm; places: Places | null; onChange: (to: (f: NoteForm) => NoteForm) => void; /** the box for a new one, asked for */ open: boolean; onClose: () => void }) {
  const c = useTheme();
  const stays = form.stay ?? [];
  const [typed, setTyped] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<Stay | 'new' | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [kinds, setKinds] = useState(false);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const say = (message: string) => useUI.getState().showToast({ message });
  const change = (to: (s: Stay[]) => Stay[]) => onChange((f) => setStays(f, to(f.stay ?? [])));
  const patch = (i: number, p: Partial<Stay>) => change((s) => s.map((x, n) => (n === i ? tidyStay({ ...x, ...p }) : x)));
  const where = form.a[0];

  const add = async () => {
    const start = parseStay(typed);
    if (!start) { say(typed.trim() ? "That link is too long to keep. Try the site's Share button for a shorter one." : 'Type a place or paste a booking link first.'); return; }
    setBusy('new');
    const got = start.l ? await readBooking(start).catch(() => null) : null;
    let s = got ?? start;
    if (!s.p) s = await findStay(s, where).catch(() => s);
    if (!here.current) return;
    setBusy(null);
    change((all) => (all.length >= MAX_STAYS ? all : [...all, s]));
    setTyped(''); setAdding(false); onClose();
    if (start.l && !got) say(noDetails());
    else if (!s.p) say(mapQueries(s, where).length ? 'Added. The map couldn\'t find it, so try a fuller address.' : 'Added. Type its address to see it on a map.');
    if (!s.p) { setEditing(stays.length); setKinds(false); }
  };
  const locate = async (i: number) => {
    const s = stays[i];
    setBusy(s);
    const found = await findStay(s, where).catch(() => null);
    if (!here.current) return;
    setBusy(null);
    if (!found) { say("The map didn't answer. Check your connection and try again."); return; }
    if (!found.p) { say('The map couldn\'t find that. Try a street and town, or just the town.'); return; }
    // typed over or moved meanwhile: leave it alone
    change((all) => all.map((x) => (x.n === s.n && x.a === s.a && x.l === s.l ? { ...x, a: found.a, p: found.p, near: found.near, t: found.t } : x)));
    setEditing(null);
  };
  const details = async (i: number) => {
    const s = stays[i];
    setBusy(s);
    const got = await readBooking(s).catch(() => null);
    const full = got && !got.p ? await findStay(got, where).catch(() => got) : got;
    if (!here.current) return;
    setBusy(null);
    if (!full) { say(noDetails()); return; }
    change((all) => all.map((x) => (x.l === s.l && x.n === s.n ? full : x)));
  };
  const drop = (i: number) => {
    const s = stays[i];
    setEditing(null);
    change((all) => all.filter((_, n) => n !== i));
    // its photo goes to the gallery, and comes back with it
    const photos = () => (places ? useNotes.getState().notes.find((n) => n.id === places.note)?.photos ?? [] : []);
    const had = places ? arrange(places.photos, places.spots).find((p) => p.at === `s${i}`)?.id : undefined;
    if (places && photos().length) useNotes.getState().setPhotos(places.note, photosWithout(arrange(photos(), places.spots), 's', i));
    useUI.getState().showToast({ message: `${stayName(s)} removed`, action: { label: 'Undo', run: () => {
      change((all) => [...all.slice(0, i), s, ...all.slice(i)]);
      if (places && photos().length) useNotes.getState().setPhotos(places.note, photosWith(photos(), 's', i, had));
    } } });
  };
  const show = open || adding;
  if (!stays.length && !show) return null;
  return (
    <View style={[styles.card, { borderColor: c.edge, backgroundColor: c.bg }]}>
      <Text accessibilityRole="header" style={[styles.head, { color: c.ink }]}>Where to stay</Text>
      {stays.map((s, i) => {
        const name = stayName(s);
        const edit = editing === i;
        return (
          <View key={i} style={[styles.stay, { borderColor: c.edge, backgroundColor: c.card }]}>
            <View style={styles.row}>
              <StayPicture key={s.i} url={s.i} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.name, { color: c.ink }]}>{name}</Text>
                {s.a && s.a.split(',')[0] !== name ? <Text style={[styles.small, { color: c.muted }]}>{s.a}</Text> : null}
                <View style={[styles.kind, { borderColor: c.edge, backgroundColor: c.soft }]}><Text style={[styles.kindText, { color: c.onSoft }]}>{s.t}</Text></View>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${name}`} onPress={() => drop(i)} style={styles.x}><Close size={13} color={c.muted} /></Pressable>
            </View>
            {places ? <PhotoSpot places={places} spot={`s${i}`} /> : null}
            {s.p ? <StayMap at={s.p} near={s.near} name={name} /> : null}
            {edit ? (
              <View style={{ gap: 6 }}>
                <Field label="Name of the place" value={s.n} onChange={(n) => patch(i, { n })} hint="Name" />
                <Field label="Address" value={s.a} onChange={(a) => patch(i, { a })} hint="Address, or just the town" onGo={() => { void locate(i); }} />
                <Bouncy accessibilityRole="button" accessibilityLabel={`Kind of place: ${s.t}. Change`} aria-expanded={kinds} onPress={() => setKinds(!kinds)} scaleTo={0.99} style={[styles.pill, { alignSelf: 'flex-start', borderColor: c.edge, backgroundColor: c.card }]}><Text style={[styles.pillText, { color: c.ink }]}>{s.t}: change</Text></Bouncy>
                {kinds ? <View accessibilityRole="radiogroup" accessibilityLabel="Kind of place" style={styles.kinds}>{STAY_TYPES.map((t) => (
                  <Bouncy key={t} accessibilityRole="radio" aria-checked={s.t === t} onPress={() => { patch(i, { t }); setKinds(false); }} style={[styles.pill, { borderColor: c.edge, backgroundColor: s.t === t ? c.violet : c.card }]}><Text style={[styles.pillText, { color: s.t === t ? c.onViolet : c.ink }]}>{t}</Text></Bouncy>
                ))}</View> : null}
                <View style={styles.row}>
                  <Bouncy accessibilityRole="button" aria-disabled={busy === s} onPress={() => { if (!busy) void locate(i); }} style={[styles.pill, { flex: 1, borderColor: c.edge, backgroundColor: c.lime }]}><Text style={[styles.pillText, { color: c.onLime }]}>{busy === s ? 'Looking…' : 'Find on the map'}</Text></Bouncy>
                  <Bouncy accessibilityRole="button" onPress={() => setEditing(null)} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}><Text style={[styles.pillText, { color: c.ink }]}>Done</Text></Bouncy>
                </View>
              </View>
            ) : (
              <View style={styles.links}>
                {s.p || s.a ? <Text {...linkProps(directions(s))} style={[styles.link, { color: c.ink }]}>Open in Maps</Text> : null}
                {s.l ? <Text {...linkProps(s.l)} accessibilityLabel={`Open the booking on ${siteName(s.l)}`} style={[styles.link, { color: c.ink }]}>Booking page</Text> : null}
                {s.l && !s.i ? <Text accessibilityRole="button" aria-disabled={busy === s} onPress={() => { if (!busy) void details(i); }} style={[styles.link, { color: c.ink }]}>{busy === s ? 'Reading the page…' : 'Get details from link'}</Text> : null}
                <Text accessibilityRole="button" accessibilityLabel={`Edit ${name}`} onPress={() => { setEditing(i); setKinds(false); }} style={[styles.link, { color: c.ink }]}>Edit</Text>
              </View>
            )}
          </View>
        );
      })}
      {show ? (
        <View style={{ gap: 6 }}>
          <Field label="Place to stay" value={typed} onChange={setTyped} hint="Hotel and address, or a booking link" onGo={() => { if (!busy) void add(); }} />
          <Text style={[styles.small, { color: c.muted }]}>{'"House in Two Harbors" works too. The map looks up what you type with OpenStreetMap.'}</Text>
          <View style={styles.row}>
            <Bouncy accessibilityRole="button" aria-disabled={busy === 'new'} onPress={() => { if (!busy) void add(); }} style={[styles.pill, { flex: 1, borderColor: c.edge, backgroundColor: c.lime }]}><Text style={[styles.pillText, { color: c.onLime }]}>{busy === 'new' ? 'Looking it up…' : 'Add this place'}</Text></Bouncy>
            <Bouncy accessibilityRole="button" onPress={() => { setTyped(''); setAdding(false); onClose(); }} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}><Text style={[styles.pillText, { color: c.ink }]}>Cancel</Text></Bouncy>
          </View>
        </View>
      ) : stays.length < MAX_STAYS ? <Text accessibilityRole="button" onPress={() => setAdding(true)} style={[styles.link, { color: c.ink }]}>+ Add another place</Text> : null}
    </View>
  );
}

const styles = themed({
  card: { borderWidth: stroke, borderRadius: radius.md, padding: 12, marginBottom: 12 },
  head: { fontFamily: font.black, fontSize: 18, lineHeight: 24, marginBottom: 8 },
  stay: { borderWidth: stroke, borderRadius: radius.md, padding: 10, gap: 8, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8 },
  picture: { width: 84, height: 84, borderWidth: stroke, borderRadius: 13 },
  name: { fontFamily: font.bold, fontSize: 17, lineHeight: 22 },
  small: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  kind: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 2, marginTop: 5 },
  kindText: { fontFamily: font.bold, fontSize: 13, lineHeight: 17 },
  x: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center', marginTop: -6, marginRight: -4 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  link: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, textDecorationLine: 'underline', paddingVertical: 12 },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: { height: 46, borderWidth: stroke, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 0, fontFamily: font.medium, fontSize: 16 },
  pill: { minHeight: minTap, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15 },
  pillText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
});
