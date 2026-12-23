import { create } from 'zustand';
import { activeLists } from '../lib/lists';
import { fileName, toAssistant, toPlainText, type ExportDoc } from '../lib/exportDocs';
import { canPdf, makePdf } from '../lib/makePdf';
import { saveFile } from '../lib/saveFile';
import { useLists } from './lists';
import { sortedNotes, useNotes } from './notes';
import { useTasks, visibleTasks } from './tasks';
import { useUI } from './ui';

/* What to export and how it's saved, shared by the Export sheet and the one-tap Save buttons. Everything is made on the device. */

export type Target = { what: 'list' | 'note'; /** null: all of them */ id: string | null };
export type Way = 'pdf' | 'ai' | 'text';

export const useExport = create<{ target: Target | null; busy: boolean }>()(() => ({ target: null, busy: false }));
export const openExport = (what: Target['what'], id: string | null) => useExport.setState({ target: { what, id } });
export const closeExport = () => useExport.setState({ target: null });

/** The lists or notes themselves, in the same order as on screen. */
export function docFor({ what, id }: Target, finished = true): ExportDoc {
  const made = Date.now();
  if (what === 'note') return { made, lists: [], notes: sortedNotes(useNotes.getState().notes).filter((n) => id == null || n.id === id) };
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

/** Saves the file and says so. False when it didn't work. */
export async function saveDoc(doc: ExportDoc, way: Way): Promise<boolean> {
  if (useExport.getState().busy) return true; // a second tap while the first is still being made
  useExport.setState({ busy: true });
  try {
    const name = fileName(doc, way === 'pdf' ? 'pdf' : way === 'ai' ? 'md' : 'txt');
    let note = '';
    if (way === 'pdf') {
      const { data, skipped } = await makePdf(doc);
      await saveFile(name, 'application/pdf', data);
      if (skipped) note = ". Emoji and some characters can't be shown in the PDF.";
    } else await saveFile(name, way === 'ai' ? 'text/markdown' : 'text/plain', textOf(doc, way));
    useUI.getState().showToast({ message: `Saved ${name}${note}` });
    return true;
  } catch { return false; } finally { useExport.setState({ busy: false }); }
}

/** The Save button beside Export: straight to a PDF (text in the phone apps). */
export async function quickSave(target: Target) {
  if (!(await saveDoc(docFor(target), canPdf ? 'pdf' : 'text'))) useUI.getState().showToast({ message: "Couldn't save the file. Check your connection and try again." });
}
