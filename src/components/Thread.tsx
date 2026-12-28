import { useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { EMOJI, MAX_COMMENT, type Reply } from '../../supabase/functions/share/copy.ts';
import { Bouncy } from './Bouncy';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { why, type Act } from '../store/share';
import { useUI } from '../store/ui';

const EMOJI_NAME: Record<string, string> = { '👍': 'thumbs up', '❤️': 'heart', '🎉': 'party', '😂': 'laughing', '🤔': 'thinking' };
const ago = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Reactions and comments on one part of a shared doc, and the buttons to add some. */
export function Thread({ spot, about, replies, act, host, owner, named, whole }: {
  spot: string; /** the part's name, kept with a comment in case the part changes */ about: string; replies: Reply[]; act: (a: Act) => Promise<void>;
  /** the owner's name, for comments without a guest */ host: string; /** the owner may take away anyone's */ owner?: boolean; /** says which part each comment is about */ named?: boolean; /** says what it's for, where it follows another part's */ whole?: boolean;
}) {
  const c = useTheme();
  const [open, setOpen] = useState<'react' | 'comment' | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (a: Act, after?: () => void) => {
    if (busy) return;
    setBusy(true);
    try { await act(a); after?.(); } catch (e) { useUI.getState().showToast({ message: why(e) }); }
    setBusy(false);
  };
  const said = replies.filter((r) => r.body);
  const faces = EMOJI.map((e) => { const all = replies.filter((r) => r.emoji === e); return { e, n: all.length, mine: all.some((r) => r.mine), who: all.map((r) => (r.mine ? 'you' : r.by || host)).join(', ') }; }).filter((x) => x.n);
  const react = (emoji: string) => run({ do: 'react', spot, about, emoji }, () => setOpen(null));
  const send = () => { if (text.trim()) void run({ do: 'comment', spot, about, body: text }, () => { setText(''); setOpen(null); }); };
  const small = (label: string, name: string, on: boolean, press: () => void) => (
    <Text key={label} accessibilityRole="button" accessibilityLabel={name} aria-expanded={on} onPress={press} style={[styles.quiet, { color: c.ink }]}>{label}</Text>
  );
  return (
    <View>
      <View style={styles.row}>
        {faces.map((x) => (
          <Bouncy key={x.e} accessibilityRole="button" aria-pressed={x.mine} accessibilityLabel={`${EMOJI_NAME[x.e]}, ${x.n}: ${x.who}. ${x.mine ? 'Take yours back' : 'Add yours'}`} onPress={() => { void react(x.e); }}
            style={[styles.face, { borderColor: c.edge, backgroundColor: x.mine ? c.lime : c.card }]}><Text style={[styles.count, { color: x.mine ? c.onLime : c.ink }]}>{x.e} {x.n}</Text></Bouncy>
        ))}
        {small(whole ? `React to ${about}` : 'React', `React to ${about}`, open === 'react', () => setOpen(open === 'react' ? null : 'react'))}
        {small(whole ? `Comment on ${about}` : 'Comment', `Comment on ${about}`, open === 'comment', () => setOpen(open === 'comment' ? null : 'comment'))}
      </View>
      {open === 'react' ? (
        <View style={[styles.row, { marginBottom: 8 }]}>
          {EMOJI.map((e) => <Bouncy key={e} accessibilityRole="button" accessibilityLabel={`${EMOJI_NAME[e]} for ${about}`} onPress={() => { void react(e); }} style={[styles.pick, { borderColor: c.edge, backgroundColor: c.card }]}><Text style={styles.emoji}>{e}</Text></Bouncy>)}
        </View>
      ) : null}
      {said.map((r) => (
        <View key={r.id} style={[styles.said, { borderColor: c.rule }]}>
          <Text style={[styles.who, { color: c.muted }]}>{`${r.mine ? 'You' : r.by || host}, ${ago(r.at)}${named && r.about ? ` · ${r.about}` : ''}`}</Text>
          <Text style={[styles.body, { color: c.ink }]}>{r.body}</Text>
          {r.mine || owner ? <Text accessibilityRole="button" accessibilityLabel={`Delete the comment: ${r.body.slice(0, 60)}`} onPress={() => { void run({ do: 'unsay', id: r.id }); }} style={[styles.del, { color: c.muted }]}>Delete</Text> : null}
        </View>
      ))}
      {open === 'comment' ? (
        <View style={{ gap: 6, marginBottom: 8 }}>
          <TextInput value={text} onChangeText={setText} multiline autoFocus maxLength={MAX_COMMENT} accessibilityLabel={`Your comment on ${about}`} placeholder="Write a comment" placeholderTextColor={c.muted}
            style={[styles.input, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
          <Bouncy accessibilityRole="button" aria-disabled={busy || !text.trim()} onPress={send} style={[styles.send, { borderColor: c.edge, backgroundColor: c.lime, opacity: busy || !text.trim() ? 0.5 : 1 }]}><Text style={[styles.count, { color: c.onLime }]}>{busy ? 'Sending…' : 'Post comment'}</Text></Bouncy>
        </View>
      ) : null}
    </View>
  );
}

const styles = themed({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 6 },
  face: { minHeight: 36, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 11, justifyContent: 'center' },
  pick: { width: minTap + 4, height: minTap, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 20, lineHeight: 26 },
  count: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  quiet: { fontFamily: font.bold, fontSize: 14, lineHeight: 20, textDecorationLine: 'underline', paddingVertical: 12, paddingRight: 8 },
  said: { borderLeftWidth: 3, paddingLeft: 10, marginBottom: 8 },
  who: { fontFamily: font.bold, fontSize: 13, lineHeight: 18 },
  body: { fontFamily: font.medium, fontSize: 16, lineHeight: 22 },
  del: { alignSelf: 'flex-start', fontFamily: font.bold, fontSize: 13, lineHeight: 18, textDecorationLine: 'underline', paddingVertical: 6 },
  input: { minHeight: 84, borderWidth: stroke, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 10, fontFamily: font.medium, fontSize: 16, lineHeight: 22, textAlignVertical: 'top' },
  send: { minHeight: minTap, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
