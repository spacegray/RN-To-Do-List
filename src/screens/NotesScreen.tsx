import { useMemo } from 'react';
import { usePersistentState } from '../store/drafts';
import { Platform, ScrollView, Text, TextInput, useWindowDimensions, View, type HostInstance } from "react-native";
import Animated, { FadeInDown, FadeOutLeft, LinearTransition } from 'react-native-reanimated';
import { useShallow } from 'zustand/react/shallow';
import { Header } from '../components/Header';
import { Bouncy } from '../components/Bouncy';
import { Lock } from '../components/Icons';
import { TemplateStack } from '../components/NewNote';
import { pickNewNote } from '../components/newNotePick';
import { ExportButton } from '../components/ExportSheet';
import { PhotoThumb } from '../components/NotePhotos';
import { useTourTarget } from '../components/tour';
import { useFooterScroll } from '../components/Footer';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke, type } from '../theme/tokens';
import { restShadow, themed } from '../theme/styles';
import { isLedger } from '../theme/look';
import { Grain } from '../components/Grain';
import { HOME_WIDE } from '../components/Home';
import { sortedNotes, useNotes, type Note } from '../store/notes';
import { isBlank, isSheet, readForm, TEMPLATES } from '../lib/noteForm';
import { useUI } from '../store/ui';
import { folderCounts, folderName, FOLDERS } from '../lib/folders';
import { formatDue } from '../lib/parseTask';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function NoteCard({ note, onOpen, tourRef }: { note: Note; onOpen: () => void; tourRef?: (n: HostInstance | null) => void }) {
  const c = useTheme();
  const form = useMemo(() => readForm(note.form, note.body), [note.form, note.body]);
  const when = new Date(note.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const thumb = note.locked ? null : note.photos?.find((p) => p.at === 'top') ?? note.photos?.[0];
  // beside a photo the words share its height, two lines of them
  const words = note.body ? <Text style={[type.small, { color: c.ink, fontSize: 16, lineHeight: 23 }]} numberOfLines={thumb ? 2 : 3}>{thumb ? note.body.replace(/\n\s*\n/g, '\n') : note.body}</Text> : null;
  return (
    <Animated.View ref={tourRef} entering={FadeInDown.springify().damping(18)} exiting={FadeOutLeft.duration(180)} layout={LinearTransition.springify().damping(20)}>
      <Bouncy onPress={onOpen} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={`Open ${note.locked ? 'locked note' : form ? 'doc' : 'note'} ${note.title || 'Untitled'}`}
        style={[styles.card, { backgroundColor: c.card, borderColor: c.edge }, restShadow(c)]}>
        <Grain strength={0.6} />
        <View style={styles.withThumb}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.cardTop}>
              <Text style={[type.title, { color: c.ink, fontSize: 21, lineHeight: 26, flex: 1 }]} numberOfLines={1}>{note.title || 'Untitled'}</Text>
              {note.pinned ? <Text style={[type.label, { color: c.violet }]} accessibilityLabel="Pinned">Pinned</Text> : null}
            </View>
            <Text style={[type.label, { color: c.muted, textTransform: 'none', marginBottom: 8 }]}>{note.folder ? `${folderName(note.folder)} · ` : ''}{form ? `${TEMPLATES[form.k].name} · ` : isBlank(note.form) ? 'Blank sheet · ' : note.calc ? 'From Calc · ' : ''}{note.photos?.length ? `${note.photos.length === 1 ? '1 photo' : `${note.photos.length} photos`} · ` : ''}{when}</Text>
            {thumb ? words : null}
          </View>
          {thumb ? <PhotoThumb photo={thumb} size={84} /> : null}
        </View>
        {note.calc ? (
          <View style={[styles.calc, { borderColor: c.edge, backgroundColor: c.bg }]}>
            {note.calc.slice(-3).map((l, i) => (
              <Text key={i} style={[styles.calcLine, { color: c.ink }]} numberOfLines={1}>{l.expr} = <Text style={{ fontFamily: font.monoBold }}>{l.result}</Text></Text>
            ))}
            {note.calc.length > 3 ? <Text style={[styles.calcLine, { color: c.muted }]}>+ {note.calc.length - 3} more</Text> : null}
          </View>
        ) : null}
        {thumb ? null : words}
        {note.locked ? (
          <View style={[styles.rem, styles.locked, { backgroundColor: c.soft, borderColor: c.edge }]}>
            <Lock size={14} color={c.onSoft} /><Text style={[styles.remText, { color: c.onSoft }]}>Locked</Text>
          </View>
        ) : null}
        {note.reminder ? (
          <View style={[styles.rem, { backgroundColor: note.fired ? c.cardAlt : c.lime, borderColor: c.edge }]}>
            <Text style={[styles.remText, { color: note.fired ? c.muted : c.onLime }]}>{isLedger() ? '' : '⏰ '}{formatDue(note.reminder)}</Text>
          </View>
        ) : null}
      </Bouncy>
    </Animated.View>
  );
}

export function NotesScreen() {
  const c = useTheme();
  const onFooterScroll = useFooterScroll();
  const plain = isLedger();
  const wide = useWindowDimensions().width >= HOME_WIDE;
  const { all, open } = useNotes(useShallow((s) => ({ all: s.notes, open: s.open })));
  // Docs is this screen with only the template sheets, and Notes has everything else
  const docs = useUI((s) => s.tab) === 'docs';
  const at = docs ? 'docs' : 'notes';
  const [q, setQ] = usePersistentState(`${at}.search`, '');
  const [folder, setFolder] = usePersistentState(`${at}.folder`, '');
  const notes = useMemo(() => all.filter((n) => isSheet(n) === docs), [all, docs]);
  const counts = useMemo(() => folderCounts(notes), [notes]);
  const searchRef = useTourTarget(`${at}.search`);
  const newRef = useTourTarget(`${at}.new`);
  const foldersRef = useTourTarget(`${at}.folders`);
  const firstRef = useTourTarget(`${at}.first`);

  const list = useMemo(() => {
    const sorted = sortedNotes(folder ? notes.filter((n) => n.folder === folder) : notes);
    const needle = fold(q.trim());
    if (!needle) return sorted;
    return sorted.filter((n) => fold([n.title, n.body, ...(n.calc ?? []).map((l) => `${l.expr} ${l.result}`)].join(' ')).includes(needle));
  }, [notes, q, folder]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }} keyboardShouldPersistTaps="handled" onScroll={onFooterScroll} scrollEventThrottle={32}>
        {docs ? <Header label={notes.length ? `Docs · ${notes.length}` : 'Docs'} {...(plain ? null : { title: 'Docs &', accent: 'sheets.' })} /> : <Header label={`Notes · ${notes.length}`} title="Notes &" accent="reminders." />}
        {docs && !notes.length ? <View style={[styles.pad, plain && styles.roomy]}><TemplateStack wide={wide} /></View> : <View style={[styles.pad, plain && styles.column]}>
          {docs && plain ? <Text accessibilityRole="header" style={[type.hero, { color: c.ink, marginBottom: 16 }]}>Docs & sheets</Text> : null}
          <View style={styles.toolbar}>
            <TextInput
              ref={searchRef}
              value={q}
              onChangeText={setQ}
              placeholder={docs ? 'Search docs' : 'Search notes'}
              placeholderTextColor={c.muted}
              accessibilityLabel={docs ? 'Search docs' : 'Search notes'}
              style={[styles.search, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
            />
            {notes.length && !docs ? (
              <ExportButton what="note" id={null} label="Export all notes" size={48} />
            ) : null}
            <Bouncy ref={newRef} onPress={() => pickNewNote(folder || null, docs)} accessibilityRole="button" accessibilityLabel={docs ? 'New doc' : 'New note'}
              style={[styles.newBtn, { backgroundColor: c.coral, borderColor: c.edge }]}>
              <Text style={[styles.newText, { color: c.onCoral }]}>+ New</Text>
            </Bouncy>
          </View>

          {/* folders: they scroll sideways when they don't fit */}
          <View ref={foldersRef}><ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.folders} contentContainerStyle={{ gap: 6, padding: 5 }} accessibilityRole="radiogroup" accessibilityLabel="Folders">
            {[['', 'All'] as const, ...FOLDERS].map(([id, name]) => {
              const on = folder === id;
              const n = id ? counts[id] ?? 0 : notes.length;
              return (
                <Bouncy key={id} onPress={() => setFolder(id)} accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${name}, ${n} ${docs ? 'doc' : 'note'}${n === 1 ? '' : 's'}`}
                  style={[styles.folder, { borderColor: c.edge, backgroundColor: on ? c.tab : c.card }]}>
                  <Text style={[styles.folderText, { color: on ? c.onTab : c.ink }]}>{name} {n}</Text>
                </Bouncy>
              );
            })}
          </ScrollView></View>

          <View style={{ minHeight: 80 }}>
            {list.map((n, i) => (
              <NoteCard key={n.id} tourRef={i === 0 ? firstRef : undefined} note={n} onOpen={() => open(n.id)} />
            ))}
            {list.length === 0 ? (
              <View style={[styles.empty, { borderColor: c.muted }]}>
                <Text style={[type.title, { color: c.ink, textAlign: 'center' }]}>{q ? 'No matches' : folder ? `Nothing in ${folderName(folder)} yet` : 'No notes yet'}{q && folder ? ` in ${folderName(folder)}` : ''}</Text>
                <Text style={[type.small, { color: c.muted, textAlign: 'center', marginTop: 6 }]}>
                  {q ? (folder ? 'Try another word, or look in All.' : 'Try another word.') : folder ? 'Tap + New to start one here, or open a note and choose its folder.' : 'Write one, or save a calculation from Calc.'}
                </Text>
              </View>
            ) : null}
          </View>
        </View>}
      </ScrollView>
    </View>
  );
}

const styles = themed({
  pad: { paddingHorizontal: 20, paddingTop: 16 },
  roomy: { width: '100%', maxWidth: 1120, alignSelf: 'center' },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  toolbar: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  search: { flex: 1, minWidth: 0, height: 48, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 18, fontFamily: font.medium, fontSize: 16 },
  newBtn: { height: 48, paddingHorizontal: 18, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  newText: { fontFamily: font.black, fontSize: 15 },
  folders: { flexGrow: 0, margin: -5, marginBottom: 9, marginRight: -20 },
  folder: { minHeight: 44, justifyContent: 'center', borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 12 },
  folderText: { fontFamily: font.bold, fontSize: 14, lineHeight: 19 },
  card: { borderWidth: stroke, borderRadius: radius.lg, padding: 16, marginBottom: 12 },
  withThumb: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  calc: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, marginBottom: 8 },
  calcLine: { fontFamily: font.mono, fontSize: 14, lineHeight: 21 },
  rem: { alignSelf: 'flex-start', borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, marginTop: 10 },
  locked: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 0 },
  remText: { fontFamily: font.bold, fontSize: 13 },
  empty: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.lg, padding: 24 },
});
