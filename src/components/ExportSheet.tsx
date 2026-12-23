import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { create } from 'zustand';
import { Bouncy } from './Bouncy';
import { SheetFrame } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke } from '../theme/tokens';
import { activeLists } from '../lib/lists';
import { fileName, toAssistant, toPlainText, type ExportDoc } from '../lib/exportDocs';
import { canPdf, makePdf } from '../lib/makePdf';
import { saveFile } from '../lib/saveFile';
import { useLists } from '../store/lists';
import { sortedNotes, useNotes } from '../store/notes';
import { useTasks, visibleTasks } from '../store/tasks';
import { useUI } from '../store/ui';

/*
 * Export for the list or note you're looking at, or all of them: a PDF with boxes to tick, a version for AI assistants,
 * or plain text. Everything is made on the device; nothing is sent anywhere.
 */
type Target = { what: 'list' | 'note'; /** null: all of them */ id: string | null };
export const useExport = create<{ target: Target | null }>()(() => ({ target: null }));
export const openExport = (what: Target['what'], id: string | null) => useExport.setState({ target: { what, id } });
const close = () => useExport.setState({ target: null });

type Way = 'pdf' | 'ai' | 'text';

function ExportSheet({ target }: { target: Target }) {
  const c = useTheme();
  const isList = target.what === 'list';
  const [all, setAll] = useState(target.id == null);
  const [finished, setFinished] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lists = useLists((s) => s.lists);
  const tasks = useTasks((s) => s.tasks);
  const notes = useNotes((s) => s.notes);

  const [made] = useState(Date.now);
  const doc = useMemo<ExportDoc>(() => {
    if (!isList) return { made, lists: [], notes: sortedNotes(notes).filter((n) => all || n.id === target.id) };
    return {
      made, notes: [],
      // the same order as on screen
      lists: activeLists(lists).filter((l) => all || l.id === target.id).map((l) => ({
        name: l.name, color: l.color,
        tasks: visibleTasks(tasks.filter((t) => t.listId === l.id && (finished || !t.done)), 'all', made, l.sortMode),
      })),
    };
  }, [isList, all, finished, lists, tasks, notes, target.id, made]);

  const toast = (message: string) => useUI.getState().showToast({ message });
  const textOf = (way: Way) => (way === 'ai' ? toAssistant(doc) : toPlainText(doc));
  const copy = async (way: Way) => {
    try {
      if (!(await Clipboard.setStringAsync(textOf(way)))) throw new Error('blocked');
      close();
      toast(way === 'ai' ? 'Copied. Paste it into your AI assistant.' : 'Copied as plain text');
    } catch { setError("Couldn't copy. Try Save instead."); }
  };
  const save = async (way: Way) => {
    if (busy) return;
    setError('');
    setBusy(way === 'pdf');
    try {
      const name = fileName(doc, way === 'pdf' ? 'pdf' : way === 'ai' ? 'md' : 'txt');
      if (way === 'pdf') {
        const { data, skipped } = await makePdf(doc);
        await saveFile(name, 'application/pdf', data);
        toast(skipped ? `Saved ${name}. Emoji and some characters can't be shown in the PDF.` : `Saved ${name}`);
      } else {
        await saveFile(name, way === 'ai' ? 'text/markdown' : 'text/plain', textOf(way));
        toast(`Saved ${name}`);
      }
      close();
    } catch { setError(way === 'pdf' ? "Couldn't make the PDF. Check your connection and try again." : "Couldn't save the file. Try Copy instead."); }
    setBusy(false);
  };

  const ways: { way: Way; title: string; sub: string }[] = [
    ...(canPdf ? [{ way: 'pdf' as const, title: 'PDF', sub: isList ? 'Boxes you can tick on screen or on paper' : 'Keeps your colors, highlights and sizes' }] : []),
    { way: 'ai', title: 'For AI assistants', sub: 'Explains itself, with exact dates, for ChatGPT, Claude and others' },
    { way: 'text', title: 'Plain text', sub: 'For a message, an email or any app' },
  ];
  const chip = (label: string, on: boolean, press: () => void, role: 'radio' | 'checkbox') => (
    <Bouncy key={label} accessibilityRole={role} aria-checked={on} onPress={press} style={[styles.chip, { borderColor: c.edge, backgroundColor: on ? c.tab : c.card }]}>
      <Text style={[styles.chipText, { color: on ? c.onTab : c.ink }]}>{label}</Text>
    </Bouncy>
  );
  const one = isList ? lists.find((l) => l.id === target.id)?.name : notes.find((n) => n.id === target.id)?.title || 'Untitled';
  const empty = doc.lists.length + doc.notes.length === 0;

  return (
    <SheetFrame title="Export" onClose={close}>
      <View style={styles.chips}>
        {target.id != null ? chip(one ?? 'This list', !all, () => setAll(false), 'radio') : null}
        {target.id != null ? chip(isList ? 'All active lists' : 'All notes', all, () => setAll(true), 'radio') : null}
        {isList ? chip(finished ? '✓ Finished tasks' : 'Finished tasks', finished, () => setFinished(!finished), 'checkbox') : null}
      </View>
      {empty ? <Text style={[styles.sub, { color: c.muted }]}>Nothing to export yet.</Text> : ways.map(({ way, title, sub }, i) => {
        const top = i === 0;
        const ink = top ? c.onLime : c.ink;
        return (
          <View key={way} style={[styles.row, { borderColor: c.edge, backgroundColor: top ? c.lime : c.card }]}>
            <View style={styles.words}>
              <View style={styles.titleRow}>
                <Text style={[styles.title, { color: ink }]}>{title}</Text>
                {top ? <Text style={[styles.badge, { color: c.lime, backgroundColor: c.onLime }]}>Recommended</Text> : null}
              </View>
              <Text style={[styles.sub, { color: top ? c.onLime : c.muted }]}>{sub}</Text>
            </View>
            <View style={styles.buttons}>
              {(way === 'pdf' ? ['Save'] : ['Copy', 'Save']).map((b) => (
                <Bouncy key={b} accessibilityRole="button" accessibilityLabel={`${b}: ${title}`} aria-disabled={busy} onPress={() => void (b === 'Copy' ? copy(way) : save(way))}
                  style={[styles.button, { borderColor: c.edge, backgroundColor: c.card }]}>
                  <Text style={[styles.chipText, { color: c.ink }]}>{way === 'pdf' && busy ? 'Making…' : b}</Text>
                </Bouncy>
              ))}
            </View>
          </View>
        );
      })}
      {error ? <Text style={[styles.sub, { color: c.danger, marginTop: 10 }]} accessibilityLiveRegion="polite">{error}</Text> : null}
    </SheetFrame>
  );
}

/** Rendered once at the app root, above the note editor. */
export function ExportSheetHost() {
  const target = useExport((s) => s.target);
  return target ? <ExportSheet key={`${target.what}.${target.id}`} target={target} /> : null;
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, marginBottom: 14 },
  chip: { minHeight: 40, maxWidth: '100%', paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  chipText: { fontFamily: font.bold, fontSize: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, borderWidth: stroke, borderRadius: radius.md, padding: 14, marginBottom: 10 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 170 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  title: { fontFamily: font.black, fontSize: 17 },
  badge: { fontFamily: font.bold, fontSize: 12, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' },
  sub: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, marginTop: 2 },
  buttons: { flexDirection: 'row', gap: 8 },
  button: { minHeight: 44, minWidth: 64, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
