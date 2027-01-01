import { create } from 'zustand';

/** The "+ New" sheet (NewNote): open or not, and for which folder. */
export const usePicker = create<{ open: boolean; folder: string | null; docs: boolean }>()(() => ({ open: false, folder: null, docs: false }));
/** With a folder open, the new note goes in it; otherwise a template goes where it belongs. */
export const pickNewNote = (folder: string | null = null, docs = false) => usePicker.setState({ open: true, folder, docs });
