import { create } from 'zustand';
import { activeLists } from '../lib/lists';
import { fileName, toAssistant, toPlainText, type ExportDoc } from '../lib/exportDocs';
import { canPdf, makePdf, type PdfSize } from '../lib/makePdf';
import { saveFile, type Saved } from '../lib/saveFile';
import { useLists } from './lists';
import { sortedNotes, useNotes, type Note } from './notes';
import { useTasks, visibleTasks } from './tasks';
import { useUI } from './ui';
import { useVault } from './vault';
import { formStyle, readForm } from '../lib/noteForm';
import { LOCKED_LINE } from '../lib/exportData';

/* What to export and how it's saved, shared by the Export sheet and the one-tap Save buttons. Everything is made on the device. */

export type Target = { what: 'list' | 'note'; /** null: all of them */ id: string | null };
export type Way = 'pdf' | 'ai' | 'text';

export const useExport = create<{ target: Target | null; busy: boolean }>()(() => ({ target: null, busy: false }));
export const openExport = (what: Target['what'], id: string | null) => useExport.setState({ target: { what, id } });
export const closeExport = () => useExport.setState({ target: null });

/** A template's totals and day headings stand out in the file. */
const styled = (n: Note): Note => { const form = readForm(n.form, n.body); return form ? { ...n, format: formStyle(form, n.body) } : n; };

/** The lists or notes themselves, in the same order as on screen. */
export function docFor({ what, id }: Target, finished = true): ExportDoc {
  const made = Date.now();
  if (what === 'note') return { made, lists: [], notes: sortedNotes(useNotes.getState().notes).filter((n) => id == null || n.id === id).map((n) => {
    if (!n.locked) return styled(n);
    // a locked note's text only goes in when that note is open and was asked for by itself
    const secret = id == null ? null : useVault.getState().plain[n.id];
    return styled({ ...n, ...(secret ?? { body: LOCKED_LINE, format: null, calc: null, form: null }) });
  }) };
  const tasks = useTasks.getState().tasks;
  return {
    made, notes: [],
    lists: activeLists(useLists.getState().lists).filter((l) => id == null || l.id === id).map((l) => ({
      name: l.name, color: l.color,
      tasks: visibleTasks(tasks.filter((t) => t.listId === l.id && (finished || !t.done)), 'all', made, l.sortMode),
    })),
  };
}

export const textOf = (doc: ExportDoc, way: Way) => (way === 'ai' ? toAssistant(doc) : toPlainText(doc));

/** Says what happened to a file, and offers the button when the share sheet needs a tap of its own. */
export function tell(name: string, result: Saved, note = '') {
  const { showToast } = useUI.getState();
  const failed = () => showToast({ message: "Couldn't save the file. Try again." });
  if (result.how === 'saved') showToast({ message: `Saved ${name}${note}` });
  else if (result.how === 'tap') showToast({ message: 'Your file is ready', stay: true, action: { label: 'Save file', run: () => { result.again().then((r) => tell(name, r, note), failed); } } });
  else if (result.how === 'shared' && note) showToast({ message: note.replace(/^\. /, '') });
}

/** Saves the file and says so. False when it didn't work. */
export async function saveDoc(doc: ExportDoc, way: Way, size?: PdfSize): Promise<boolean> {
  if (useExport.getState().busy) return true; // a second tap while the first is still being made
  useExport.setState({ busy: true });
  try {
    const name = fileName(doc, way === 'pdf' ? 'pdf' : way === 'ai' ? 'md' : 'txt');
    let note = '';
    let result: Saved;
    if (way === 'pdf') {
      const { data, skipped } = await makePdf(doc, size);
      result = await saveFile(name, 'application/pdf', data);
      if (skipped) note = ". Emoji and some characters can't be shown in the PDF.";
    } else result = await saveFile(name, way === 'ai' ? 'text/markdown' : 'text/plain', textOf(doc, way));
    tell(name, result, note);
    return true;
  } catch { return false; } finally { useExport.setState({ busy: false }); }
}

/** The Save button beside Export: straight to a PDF (text in the phone apps). */
export async function quickSave(target: Target) {
  if (!(await saveDoc(docFor(target), canPdf ? 'pdf' : 'text'))) useUI.getState().showToast({ message: "Couldn't save the file. Check your connection and try again." });
}
