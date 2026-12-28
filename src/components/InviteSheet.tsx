import { useEffect, useMemo, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { Reply } from '../../supabase/functions/share/copy.ts';
import { Bouncy } from './Bouncy';
import { Mail } from './Icons';
import { SheetFrame } from './Shelf';
import { Thread } from './Thread';
import { Tick } from './Travelers';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { SITE } from '../lib/legal';
import { readForm, setCell, setWho, withText, type NoteForm } from '../lib/noteForm';
import { guestAddress, guestsOf, hostOf, makeCopy } from '../lib/shareCopy';
import { supabase } from '../lib/supabase';
import { alone, setPerson } from '../lib/travelers';
import { useAuth } from '../store/auth';
import { useNotes, type Note } from '../store/notes';
import { hostAct, loadMine, sendCopy, stopSharing, useShare, why } from '../store/share';
import { useUI } from '../store/ui';

/* Inviting the people on an itinerary or a bill to see a copy of it, and reading what they say. */

const close = () => useShare.setState({ inviting: null });
const toast = (message: string) => useUI.getState().showToast({ message });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** In the doc: invites people, or says who has it and how much they've said. */
export function InviteButton({ note, form }: { note: string; form: NoteForm }) {
  const c = useTheme();
  const mine = useShare((s) => s.mine[note]);
  const user = useAuth((s) => s.session?.user.id);
  const people = guestsOf(form).length;
  useEffect(() => { void loadMine(note); }, [note, user]);
  if (!supabase || (!people && !mine?.guests.length)) return null;
  const shared = mine?.guests.length ?? 0;
  const said = mine?.replies.filter((r) => r.body).length ?? 0;
  const faces = (mine?.replies.length ?? 0) - said;
  const extra = [said ? count(said, 'comment') : '', faces ? count(faces, 'reaction') : ''].filter(Boolean).join(', ');
  const open = () => { if (user) useShare.setState({ inviting: note }); else useUI.getState().showToast({ message: 'Sign in to invite people. They won\'t need an account.', action: { label: 'Sign in', run: () => useAuth.getState().openAccount() } }); };
  return (
    <Bouncy accessibilityRole="button" onPress={open} scaleTo={0.98} style={[styles.invite, { borderColor: c.edge, backgroundColor: shared ? c.card : c.lime }]}>
      <Mail size={19} color={shared ? c.ink : c.onLime} />
      <Text style={[styles.bold, { color: shared ? c.ink : c.onLime, flexShrink: 1 }]}>{shared ? `Shared with ${shared}${extra ? ` · ${extra}` : ''}` : `Invite ${people === 1 ? guestsOf(form)[0].name : `${people} people`} to see this`}</Text>
    </Bouncy>
  );
}

function Said({ note, replies, host }: { note: string; replies: Reply[]; host: string }) {
  const c = useTheme();
  const spots = [...new Set(replies.map((r) => r.spot))].sort((a, b) => Number(b === 'all') - Number(a === 'all'));
  if (!spots.includes('all')) spots.unshift('all');
  const act = (a: Parameters<typeof hostAct>[1]) => hostAct(note, a);
  return (
    <View>
      <Text accessibilityRole="header" style={[styles.head, { color: c.ink }]}>What people say</Text>
      {spots.map((s) => {
        const here = replies.filter((r) => r.spot === s);
        const about = s === 'all' ? 'the whole doc' : here[here.length - 1].about || 'a part that changed';
        return (
          <View key={s} style={[styles.part, { borderColor: c.edge, backgroundColor: c.card }]}>
            <Text style={[styles.bold, { color: c.ink }]}>{s === 'all' ? 'The whole doc' : about}</Text>
            <Thread spot={s} about={about} replies={here} act={act} host={host} owner />
          </View>
        );
      })}
    </View>
  );
}

function Sheet({ note, form }: { note: Note; form: NoteForm }) {
  const c = useTheme();
  const mine = useShare((s) => s.mine[note.id]);
  const guests = useMemo(() => guestsOf(form), [form]);
  const trip = form.k === 'itinerary';
  const [host, setHost] = useState(() => hostOf(form));
  const invited = (g: { name: string; email: string }) => mine?.guests.find((x) => (g.email ? x.email === g.email : x.name.toLowerCase() === g.name.toLowerCase()));
  // ticked to begin with: people with an address who haven't had an email yet
  const [flip, setFlip] = useState<number[]>([]);
  const ticked = guests.filter((g) => g.email && (!invited(g)?.invitedAt !== flip.includes(g.row)));
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const shared = !!mine?.guests.length;
  const run = async (what: () => Promise<void>) => { if (busy) return; setBusy(true); try { await what(); } catch (e) { toast(why(e)); } setBusy(false); };
  const send = () => run(async () => {
    const name = host.trim();
    if (!name) { toast('Add your name first, so they know who it\'s from.'); return; }
    // the name goes on the doc too, in place of "Me"
    let now = form;
    if (!hostOf(form)) {
      now = trip ? setWho(form, setPerson(form.who ?? alone(), 0, 'n', name)) : /^me$/i.test(form.g[0][0]?.[0].trim() ?? '') ? setCell(form, 0, 0, 0, name) : form;
      if (now !== form) useNotes.getState().update(note.id, { ...withText(now), format: null });
    }
    const copy = makeCopy(now, note.title, name, note.photos);
    if (!copy) return;
    const r = await sendCopy(note.id, copy, guests, ticked.map((g) => g.row));
    setFlip([]);
    toast([
      r.sent ? `${count(r.sent, 'invite')} sent.` : ticked.length ? 'No emails went out.' : 'Their copy is up to date.',
      r.limit === 'today' ? "That's all the invites for today. You can copy links instead." : r.limit === 'some' ? "Some people were emailed too recently, or don't want invites." : r.limit === 'email' ? "Email isn't set up yet. You can copy links instead." : '',
      r.failed.length ? `Couldn't email ${r.failed.join(', ')}. You can copy their link.` : '',
    ].filter(Boolean).join(' '));
  });
  const link = async (token: string, name: string) => { await Clipboard.setStringAsync(guestAddress(Platform.OS === 'web' ? window.location.origin : SITE, token)); toast(`Link for ${name} copied`); };
  return (
    <SheetFrame title={trip ? 'Share this trip' : 'Share this bill'} onClose={close}>
      <Text style={[styles.say, { color: c.muted }]}>{`Each person gets their own private link to a copy, and doesn't need an account. They can react and comment, not change it. ${trip ? 'Email addresses, booking codes and your Notes box' : 'Email addresses and your Notes box'} stay with you.`}</Text>
      {guests.length ? (<>
        <Text style={[styles.label, { color: c.muted }]}>Your name, as they will see it</Text>
        <TextInput value={host} onChangeText={(v) => setHost(v.slice(0, 40))} accessibilityLabel="Your name, as they will see it" autoComplete="name" placeholder="Your name" placeholderTextColor={c.muted} style={[styles.input, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
      </>) : <Text style={[styles.say, { color: c.ink, marginTop: 10 }]}>{trip ? 'Add the people coming under Who\'s going, then invite them here.' : 'Add everyone and their amounts, then invite them here.'}</Text>}
      {guests.map((g) => {
        const x = invited(g);
        const state = x?.openedAt ? `Opened ${day(x.openedAt)}` : x?.invitedAt ? `Emailed ${day(x.invitedAt)}` : x ? 'Link ready' : '';
        return (
          <View key={g.row} style={[styles.guest, { borderColor: c.rule }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              {g.email ? <Tick on={ticked.some((t) => t.row === g.row)} label={g.name} say={[g.email, state].filter(Boolean).join(' · ')} name={`Email ${g.name}`} onPress={() => setFlip((f) => (f.includes(g.row) ? f.filter((r) => r !== g.row) : [...f, g.row]))} />
                : <View style={{ paddingVertical: 8 }}><Text style={[styles.bold, { color: c.ink }]}>{g.name}</Text><Text style={[styles.say, { color: c.muted }]}>{state || 'No email, so you can copy a link for them'}</Text></View>}
            </View>
            {x ? <Bouncy accessibilityRole="button" accessibilityLabel={`Copy the link for ${g.name}`} onPress={() => { void link(x.token, g.name); }} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}><Text style={[styles.bold, { color: c.ink }]}>Copy link</Text></Bouncy> : null}
          </View>
        );
      })}
      {guests.length ? (
        <Bouncy accessibilityRole="button" aria-disabled={busy} onPress={() => { void send(); }} style={[styles.go, { borderColor: c.edge, backgroundColor: c.lime, opacity: busy ? 0.5 : 1 }]}>
          <Text style={[styles.big, { color: c.onLime }]}>{busy ? 'One moment…' : ticked.length ? `Email ${ticked.length === 1 ? ticked[0].name : count(ticked.length, 'invite')}` : shared ? 'Update their copy' : 'Make their links'}</Text>
        </Bouncy>
      ) : null}
      {shared ? (<>
        <Text style={[styles.say, { color: c.muted, marginTop: 8 }]}>{`They see it as it was ${mine.updatedAt ? `on ${day(mine.updatedAt)}` : 'when you last shared it'}. After changing it, send again to update their copy.`}</Text>
        {mine.updatedAt ? <Said note={note.id} replies={mine.replies} host={host || 'You'} /> : null}
        {sure ? (
          <View style={[styles.part, { borderColor: c.danger, backgroundColor: c.card }]}>
            <Text style={[styles.say, { color: c.ink }]}>Every link stops working, and the comments are deleted. Your doc stays as it is.</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <Bouncy accessibilityRole="button" onPress={() => { void run(async () => { await stopSharing(note.id); setSure(false); toast('Not shared any more'); }); }} style={[styles.pill, { flex: 1, borderColor: c.danger, backgroundColor: c.card }]}><Text style={[styles.bold, { color: c.danger }]}>Stop sharing</Text></Bouncy>
              <Bouncy accessibilityRole="button" onPress={() => setSure(false)} style={[styles.pill, { flex: 1, borderColor: c.edge, backgroundColor: c.card }]}><Text style={[styles.bold, { color: c.ink }]}>Keep it shared</Text></Bouncy>
            </View>
          </View>
        ) : <Text accessibilityRole="button" onPress={() => setSure(true)} style={[styles.stop, { color: c.danger }]}>Stop sharing</Text>}
      </>) : null}
    </SheetFrame>
  );
}

/** Rendered once at the app root, above the note editor. */
export function InviteSheetHost() {
  const id = useShare((s) => s.inviting);
  const note = useNotes((s) => s.notes.find((n) => n.id === id));
  const form = useMemo(() => (note?.form && !note.locked ? readForm(note.form, note.body) : null), [note]);
  return note && form ? <Sheet key={note.id} note={note} form={form} /> : null;
}

const styles = themed({
  invite: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, minHeight: 48, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 8, marginBottom: 12 },
  bold: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  big: { fontFamily: font.black, fontSize: 17, lineHeight: 22 },
  say: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  label: { fontFamily: font.bold, fontSize: 13, lineHeight: 18, marginTop: 12, marginBottom: 4 },
  input: { height: 46, borderWidth: stroke, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 0, fontFamily: font.medium, fontSize: 16, marginBottom: 6 },
  guest: { flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, paddingVertical: 4 },
  pill: { minHeight: minTap, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  go: { minHeight: 50, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  head: { fontFamily: font.black, fontSize: 18, lineHeight: 24, marginTop: 18, marginBottom: 6 },
  part: { borderWidth: stroke, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8 },
  stop: { alignSelf: 'flex-start', fontFamily: font.bold, fontSize: 15, lineHeight: 20, textDecorationLine: 'underline', paddingVertical: 14 },
});
