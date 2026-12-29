import { lazy, Suspense, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { canPopOut } from '../lib/popOut';
import { useNotes } from '../store/notes';
import { closePopOut, usePopOut } from '../store/popOut';
import { useUI } from '../store/ui';

// it comes with the note editor's download
const Page = lazy(() => import('./RichBody').then((m) => ({ default: m.PopOutPage })));

/** Draws the popped-out note into its window, and closes it when the note shouldn't be showing any more. */
export function NotePopOut() {
  const out = usePopOut((s) => s.out);
  const note = useNotes((s) => (out ? s.notes.find((n) => n.id === out.id) : undefined));
  const saver = useUI((s) => s.saver);
  // deleted, locked, signed out, or the screen saver is hiding things
  const stay = canPopOut(note) && !saver;
  useEffect(() => { if (out && !stay) closePopOut(); }, [out, stay]);
  useEffect(() => {
    window.addEventListener('pagehide', closePopOut);
    return () => window.removeEventListener('pagehide', closePopOut);
  }, []);
  if (!out || !note || !stay) return null;
  return createPortal(<Suspense fallback={null}><Page key={note.id} note={note} win={out.win} /></Suspense>, out.win.document.body);
}
