import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Reply } from '../../supabase/functions/share/copy.ts';
import { AmpKey } from './AmpKey';
import { Bouncy } from './Bouncy';
import { linkProps } from './Links';
import { StayMap } from './StayMap';
import { StayPicture } from './Stays';
import { Thread } from './Thread';
import { Toast } from './Toast';
import { useTheme } from '../theme/useTheme';
import { font, minTap, PHONE, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { siteName } from '../lib/links';
import { directions } from '../lib/stays';
import { guestFrom } from '../lib/shareCopy';
import { call, why, type Act, type Opened } from '../store/share';

/* What an invited person sees: a copy of a trip or a bill, opened with their own link, without an account. */

const here = () => (Platform.OS === 'web' && typeof window !== 'undefined' ? guestFrom(window.location.href) : null);
/** The invitation in the address, if there is one. */
export function useInvitation() {
  const [guest, setGuest] = useState(here);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const on = () => setGuest(here());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const leave = () => { window.history.replaceState(null, '', window.location.pathname); setGuest(null); };
  return { guest, leave };
}

export function GuestPage({ token, stop, leave }: { token: string; stop: boolean; leave: () => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const phone = width < PHONE;
  const [doc, setDoc] = useState<Opened | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [muted, setMuted] = useState<'ask' | 'done' | null>(stop ? 'ask' : null);

  const load = useCallback(() => call<Opened>({ do: 'open', token }).then(
    (d) => { setDoc(d); setProblem(null); },
    (e) => setProblem(e instanceof Error && e.message === 'gone' ? 'gone' : why(e)),
  ), [token]);
  useEffect(() => {
    void load();
    // what others say turns up while the page is open
    const again = () => { if (document.visibilityState === 'visible') void load(); };
    const t = setInterval(again, 60000);
    document.addEventListener('visibilitychange', again);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', again); };
  }, [load]);

  const copy = doc?.copy;
  useEffect(() => { if (copy) document.title = `${copy.title} · Plan & Figure`; }, [copy]);
  const act = async (a: Act) => {
    const { replies } = await call<{ replies: Reply[] }>({ ...a, token });
    setDoc((d) => (d ? { ...d, replies } : d));
  };
  const host = copy?.host || 'The host';
  const replies = doc?.replies ?? [];
  const spots = new Set<string>(copy ? ['all', 'say', ...copy.stays.map((s) => s.id), ...copy.days.flatMap((d, g) => [`d${g}`, ...d.plans.map((p) => p.id)])] : []);
  const thread = (spot: string, about: string) => <Thread spot={spot} about={about} host={host} act={act} named={spot === 'all'} whole={/^d\d/.test(spot)}
    // comments on something that has since been changed or removed move to the whole trip
    replies={replies.filter((r) => r.spot === spot || (spot === 'all' && !spots.has(r.spot) && r.body))} />;

  const button = (label: string, press: () => void, main = true) => <Bouncy accessibilityRole="button" onPress={press} style={[styles.button, { borderColor: c.edge, backgroundColor: main ? c.lime : c.card }]}><Text style={[styles.bold, { color: main ? c.onLime : c.ink }]}>{label}</Text></Bouncy>;
  const card = (key: string, body: ReactNode, fill: string = c.card) => <View key={key} style={[styles.card, { borderColor: c.edge, backgroundColor: fill }]}>{body}</View>;
  const head = (text: string) => <Text accessibilityRole="header" style={[styles.head, { color: c.ink }]}>{text}</Text>;
  const picture = (id: string, name: string, ratio = 1.8) => { const uri = id ? doc?.links[id] : ''; return uri ? <Image source={{ uri }} accessibilityLabel={name} resizeMode="cover" style={[styles.photo, { aspectRatio: ratio, borderColor: c.edge }]} /> : null; };
  const link = (url: string, label: string, name?: string) => <Text {...linkProps(url)} accessibilityLabel={name ?? label} style={[styles.link, { color: c.ink }]}>{label}</Text>;

  const message = (title: string, say: string, more?: ReactNode) => <View style={{ gap: 10, paddingVertical: 40 }}><Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{title}</Text><Text style={[styles.say, { color: c.muted }]}>{say}</Text>{more}</View>;
  let page: ReactNode;
  if (muted) {
    const quiet = () => { call({ do: 'mute', token }).then(() => setMuted('done'), (e) => setProblem(why(e))); };
    page = muted === 'done' ? message('No more invites', "We won't email invitations to this address again. Links you already have still work.", button('See what was shared', () => setMuted(null), false))
      : message('Stop invitation emails?', "We won't send invitations to this address again, from anyone on Plan & Figure.", <>{problem ? <Text style={[styles.say, { color: c.danger }]}>{problem}</Text> : null}{button('Stop these emails', quiet)}{button('Keep them', () => setMuted(null), false)}</>);
  } else if (!copy || !doc) {
    page = problem === 'gone' ? message("This isn't shared any more", 'The person who sent it may have stopped sharing, or made you a new link. Ask them to send it again.')
      : problem ? message("Couldn't open this", problem, button('Try again', () => { void load(); })) : message('Opening…', '');
  } else {
    const mine = copy.bill?.rows[doc.me.row];
    page = (<>
      <Text style={[styles.say, { color: c.muted }]}>{`Hi ${doc.me.name}. ${host} shared this with you.`}</Text>
      <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{copy.title}</Text>
      {[copy.where, copy.dates].some(Boolean) ? <Text style={[styles.bold, { color: c.ink, marginBottom: 12 }]}>{[copy.where, copy.dates].filter(Boolean).join(' · ')}</Text> : null}
      {picture(copy.photo, copy.title, phone ? 1.5 : 2.2)}
      {copy.say ? card('say', <><Text style={[styles.label, { color: c.onSoft }]}>{`From ${host}`}</Text><Text style={[styles.note, { color: c.onSoft }]}>{copy.say}</Text></>, c.soft) : null}
      {copy.say ? <View style={{ marginTop: -8 }}>{thread('say', `${host}'s note`)}</View> : null}
      {copy.bill ? (<>
        {mine ? card('mine', <>
          <Text style={[styles.label, { color: c.onLime }]}>Your share</Text>
          <Text style={[styles.sum, { color: c.onLime }]}>{mine.pays}</Text>
          {copy.bill.link ? <Text {...linkProps(copy.bill.link)} style={[styles.pay, { color: c.inverseInk, backgroundColor: c.ink }]}>{`Pay with ${copy.bill.way}`}</Text>
            : copy.bill.way ? <Text style={[styles.bold, { color: c.onLime }]}>{`Pay with ${copy.bill.way}${copy.bill.to ? `: ${copy.bill.to}` : ''}`}</Text> : null}
        </>, c.lime) : null}
        {card('bill', <>
          {head('The whole bill')}
          {[...copy.bill.rows.map((r) => [r.name, r.pays]), ...copy.bill.sums].map(([a, b], i) => (
            <View key={i} style={[styles.pair, i === copy.bill!.rows.length && { borderTopWidth: 1, borderColor: c.rule, marginTop: 6, paddingTop: 8 }]}><Text style={[styles.say, { color: c.ink, flex: 1 }]}>{a}</Text><Text style={[styles.bold, { color: c.ink }]}>{b}</Text></View>
          ))}
        </>)}
      </>) : null}
      {copy.who.length ? card('who', <>
        {head("Who's going")}
        {copy.who.map((p, i) => <View key={i} style={{ paddingVertical: 3 }}><Text style={[styles.bold, { color: c.ink }]}>{p.name}</Text>{p.travel ? <Text style={[styles.say, { color: c.muted }]}>{p.travel}</Text> : null}</View>)}
      </>) : null}
      {copy.stays.length ? card('stay', <>
        {head('Where to stay')}
        {copy.stays.map((s, i) => (
          <View key={s.id} style={[{ gap: 8 }, i > 0 && { borderTopWidth: 1, borderColor: c.rule, paddingTop: 12 }]}>
            {picture(s.photo, s.name)}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {doc.links[s.photo] ? null : <StayPicture url={s.image} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.bold, { color: c.ink }]}>{s.name}</Text>
                {s.address ? <Text style={[styles.say, { color: c.muted }]}>{s.address}</Text> : null}
                {s.type !== s.name ? <Text style={[styles.say, { color: c.muted }]}>{s.type}</Text> : null}
              </View>
            </View>
            {s.at ? <StayMap at={s.at} near={s.near} name={s.name} /> : null}
            <View style={styles.links}>
              {s.at || s.address ? link(directions({ n: s.name, a: s.address, p: s.at }), 'Open in Maps') : null}
              {s.link ? link(s.link, siteName(s.link), `Open ${siteName(s.link)}`) : null}
            </View>
            {thread(s.id, s.name)}
          </View>
        ))}
      </>) : null}
      {copy.days.map((d, g) => (d.plans.length || d.photo ? card(`d${g}`, <>
        {head(`Day ${g + 1}`)}
        {picture(d.photo, `Day ${g + 1}`)}
        {d.plans.map((p, i) => {
          const name = p.plan || p.note || p.time || 'A plan';
          return (
            <View key={p.id} style={[{ paddingTop: 8 }, i > 0 && { borderTopWidth: 1, borderColor: c.rule }]}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  {p.time ? <Text style={[styles.label, { color: c.muted }]}>{p.time}</Text> : null}
                  <Text style={[styles.bold, { color: c.ink }]}>{name}</Text>
                  {p.note && p.note !== name ? <Text style={[styles.say, { color: c.muted }]}>{p.note}</Text> : null}
                </View>
                {p.cost ? <Text style={[styles.bold, { color: c.ink }]}>{p.cost}</Text> : null}
              </View>
              {p.link ? <View style={{ flexDirection: 'row', gap: 10, marginTop: p.image ? 8 : 0 }}><StayPicture url={p.image} /><View style={{ flex: 1, minWidth: 0 }}>{p.page && p.page !== name ? <Text style={[styles.say, { color: c.ink }]}>{p.page}</Text> : null}{link(p.link, siteName(p.link), `Open ${p.page || name} on ${siteName(p.link)}`)}</View></View> : null}
              {thread(p.id, name)}
            </View>
          );
        })}
        <View style={{ borderTopWidth: 1, borderColor: c.rule, marginTop: 2 }}>{thread(`d${g}`, `Day ${g + 1}`)}</View>
      </>) : null))}
      {copy.total ? <Text style={[styles.bold, { color: c.ink, marginBottom: 14 }]}>{`Trip total: ${copy.total}`}</Text> : null}
      {copy.gallery.length ? <View style={styles.gallery}>{copy.gallery.map((id, i) => <View key={id} style={{ width: '48%' }}>{picture(id, `Photo ${i + 1}`, 1.2)}</View>)}</View> : null}
      {card('all', <>{head(copy.kind === 'trip' ? 'The whole trip' : 'Questions about the bill?')}{thread('all', copy.kind === 'trip' ? 'the whole trip' : 'the bill')}</>)}
      <Text style={[styles.say, { color: c.muted }]}>{`This is ${host}'s plan as of ${new Date(doc.updatedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}. Your link is just for you: ${host} and everyone invited can see your name and what you write here.`}</Text>
    </>);
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}><AmpKey size={34} /><Text style={[styles.bold, { color: c.ink }]}>Plan & Figure</Text></View>
        {page}
        <View style={[styles.try, { borderColor: c.edge }]}>
          <Text style={[styles.head, { color: c.ink, marginBottom: 0 }]}>Planning something too?</Text>
          <Text style={[styles.say, { color: c.muted }]}>Lists, trips, bills and notes in one place.</Text>
          {button('View on the app', leave, false)}
        </View>
      </ScrollView>
      <Toast bottom={insets.bottom + 16} />
    </View>
  );
}

const styles = themed({
  page: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 18 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  title: { fontFamily: font.black, fontSize: 34, lineHeight: 39, letterSpacing: -0.6, marginBottom: 6 },
  say: { fontFamily: font.medium, fontSize: 15, lineHeight: 21 },
  note: { fontFamily: font.medium, fontSize: 17, lineHeight: 24 },
  bold: { fontFamily: font.bold, fontSize: 17, lineHeight: 23 },
  label: { fontFamily: font.bold, fontSize: 14, lineHeight: 19 },
  head: { fontFamily: font.black, fontSize: 20, lineHeight: 26, marginBottom: 6 },
  sum: { fontFamily: font.black, fontSize: 38, lineHeight: 44 },
  pay: { alignSelf: 'flex-start', fontFamily: font.bold, fontSize: 16, lineHeight: 22, borderRadius: radius.pill, paddingHorizontal: 20, paddingVertical: 12, marginTop: 8, overflow: 'hidden' },
  pair: { flexDirection: 'row', gap: 12, paddingVertical: 3 },
  card: { borderWidth: stroke, borderRadius: radius.lg, padding: 14, marginBottom: 14 },
  photo: { width: '100%', borderWidth: stroke, borderRadius: radius.md, marginBottom: 12 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  link: { alignSelf: 'flex-start', fontFamily: font.bold, fontSize: 15, lineHeight: 20, textDecorationLine: 'underline', paddingVertical: 10 },
  button: { minHeight: minTap + 4, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  try: { borderTopWidth: stroke, marginTop: 26, paddingTop: 20, gap: 8 },
});
