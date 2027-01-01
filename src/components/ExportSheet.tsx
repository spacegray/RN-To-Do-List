import { useState } from 'react';
import { Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Bouncy } from './Bouncy';
import { Download, Save } from './Icons';
import { SheetFrame } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { isLedger } from '../theme/look';
import { activeLists } from '../lib/lists';
import { canPdf, pdfSize, type PdfSize } from '../lib/makePdf';
import { savesByShare } from '../lib/saveFile';
import { closeExport, docFor, openExport, quickSave, saveDoc, textOf, useExport, type Target, type Way } from '../store/exporting';
import { useLists } from '../store/lists';
import { useNotes } from '../store/notes';
import { useUI } from '../store/ui';

/*
 * Export for the list or note you're looking at, or all of them: a PDF with boxes to tick, a version for AI assistants,
 * or plain text. Everything is made on the device; nothing is sent anywhere.
 */
function ExportSheet({ target }: { target: Target }) {
  const c = useTheme();
  const isList = target.what === 'list';
  const [all, setAll] = useState(target.id == null);
  const [finished, setFinished] = useState(true);
  const busy = useExport((s) => s.busy);
  const [making, setMaking] = useState<Way | null>(null);
  const [size, setSize] = useState<PdfSize>(pdfSize);
  const [error, setError] = useState('');
  const lists = useLists((s) => s.lists);
  const notes = useNotes((s) => s.notes);

  const goal: Target = { what: target.what, id: all ? null : target.id };
  const toast = (message: string) => useUI.getState().showToast({ message });
  const copy = async (way: Way) => {
    try {
      if (!(await Clipboard.setStringAsync(textOf(docFor(goal, finished), way)))) throw new Error('blocked');
      closeExport();
      toast(way === 'ai' ? 'Copied. Paste it into your AI assistant.' : 'Copied as plain text');
    } catch { setError("Couldn't copy. Try Save instead."); }
  };
  const save = async (way: Way) => {
    if (busy) return;
    setError('');
    setMaking(way);
    if (await saveDoc(docFor(goal, finished), way, size)) closeExport();
    else setError(way === 'pdf' ? "Couldn't make the PDF. Check your connection and try again." : "Couldn't save the file. Try Copy instead.");
  };

  const ways: { way: Way; title: string; sub: string }[] = [
    ...(canPdf ? [{ way: 'pdf' as const, title: 'PDF', sub: isList ? 'A notepad sheet with boxes to tick and lines to add more' : 'A notepad sheet that keeps your colors and highlights' }] : []),
    { way: 'ai', title: 'For AI assistants', sub: 'Explains itself, with exact dates, for ChatGPT, Claude and others' },
    { way: 'text', title: 'Plain text', sub: 'For a message, an email or any app' },
  ];
  const chip = (label: string, on: boolean, press: () => void, role: 'radio' | 'checkbox') => (
    <Bouncy key={label} accessibilityRole={role} aria-checked={on} onPress={press} style={[styles.chip, { borderColor: c.edge, backgroundColor: on ? c.tab : c.card }]}>
      <Text style={[styles.chipText, { color: on ? c.onTab : c.ink }]}>{label}</Text>
    </Bouncy>
  );
  const one = isList ? lists.find((l) => l.id === target.id)?.name : notes.find((n) => n.id === target.id)?.title || 'Untitled';
  const empty = isList ? !activeLists(lists).length : !notes.length;

  return (
    <SheetFrame title="Export" onClose={closeExport}>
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
              {way === 'pdf' ? (<>
                <View style={styles.sizes} accessibilityRole="radiogroup" accessibilityLabel="PDF size">
                  {(['phone', 'print'] as const).map((s) => (
                    <Bouncy key={s} accessibilityRole="radio" aria-checked={size === s} onPress={() => setSize(s)}
                      style={[styles.size, { borderColor: c.onLime, backgroundColor: size === s ? c.onLime : 'transparent' }]}>
                      <Text style={[styles.chipText, { color: size === s ? c.lime : c.onLime }]}>{s === 'phone' ? 'Phone' : 'Print'}</Text>
                    </Bouncy>
                  ))}
                </View>
                <Text style={[styles.sub, { color: c.onLime }]}>{size === 'phone' ? 'Large text that fits a phone screen' : 'A full page, for paper or a computer'}</Text>
              </>) : null}
            </View>
            <View style={styles.buttons}>
              {(way === 'pdf' ? ['Save'] : ['Copy', 'Save']).map((b) => (
                <Bouncy key={b} accessibilityRole="button" accessibilityLabel={`${b}: ${title}`} aria-disabled={busy} onPress={() => void (b === 'Copy' ? copy(way) : save(way))}
                  style={[styles.button, { borderColor: c.edge, backgroundColor: c.card }]}>
                  {b === 'Save' ? <Save size={17} color={c.ink} /> : null}
                  <Text style={[styles.chipText, { color: c.ink }]}>{way === making && busy && b === 'Save' ? 'Making…' : b}</Text>
                </Bouncy>
              ))}
            </View>
          </View>
        );
      })}
      {savesByShare() && !empty ? <Text style={[styles.sub, { color: c.muted }]}>To keep the file on this device, tap Save, then choose Save to Files.</Text> : null}
      {error ? <Text style={[styles.sub, { color: c.danger, marginTop: 10 }]} accessibilityLiveRegion="polite">{error}</Text> : null}
    </SheetFrame>
  );
}

/** Export, easy to spot: a solid circle, or with its name where there's room. */
export function ExportButton({ what, id, label, size = minTap, named = false }: Target & { label: string; size?: number; named?: boolean }) {
  const c = useTheme();
  const [fill, on] = isLedger() ? [c.card, c.ink] : [c.ink, c.inverseInk];
  return (
    <Bouncy accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={() => openExport(what, id)}
      style={[styles.tool, { height: size, borderColor: c.edge, backgroundColor: fill }, named ? styles.named : { width: size }]}>
      <Download size={19} color={on} />
      {named ? <Text style={[styles.chipText, { color: on }]}>Export</Text> : null}
    </Bouncy>
  );
}

/** Saves a PDF straight away. */
export function SaveButton({ what, id, size = minTap, named = false }: Target & { size?: number; named?: boolean }) {
  const c = useTheme();
  const busy = useExport((s) => s.busy);
  return (
    <Bouncy accessibilityRole="button" accessibilityLabel={canPdf ? 'Save as PDF' : 'Save as text'} aria-disabled={busy} hitSlop={4} onPress={() => void quickSave({ what, id })}
      style={[styles.tool, { height: size, borderColor: c.edge, backgroundColor: c.card, opacity: busy ? 0.5 : 1 }, named ? styles.named : { width: size }]}>
      <Save size={19} color={c.ink} />
      {named ? <Text style={[styles.chipText, { color: c.ink }]}>Save</Text> : null}
    </Bouncy>
  );
}

/** Rendered once at the app root, above the note editor. */
export function ExportSheetHost() {
  const target = useExport((s) => s.target);
  return target ? <ExportSheet key={`${target.what}.${target.id}`} target={target} /> : null;
}

const styles = themed({
  tool: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: stroke, borderRadius: radius.pill },
  named: { paddingHorizontal: 14 },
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
  sizes: { flexDirection: 'row', gap: 6, marginTop: 10, marginBottom: 2 },
  size: { minHeight: 40, minWidth: 72, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  button: { flexDirection: 'row', gap: 6, minHeight: 44, minWidth: 64, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
