import { lazy, Suspense, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { canPopOut } from '../lib/popOut';
import { useNotes } from '../store/notes';
import { closePopOut, usePopOut } from '../store/popOut';
import { selectLanding, useUI } from '../store/ui';
import { PopOutCalc } from './PopOutCalc';

// it comes with the note editor's download
const NotePage = lazy(() => import('./RichBody').then((m) => ({ default: m.PopOutPage })));

/** Draws the popped-out note or calculator into its window, and closes it when that shouldn't be showing any more. */
export function PopOutWindow() {
  const out = usePopOut((s) => s.out);
  const note = useNotes((s) => (out?.kind === 'note' ? s.notes.find((n) => n.id === out.id) : undefined));
  const saver = useUI((s) => s.saver);
  const landing = useUI(selectLanding);
  // a note: deleted, locked or signed out; the calculator: back on the landing, as after signing out; either: the screen saver
  const stay = !saver && (out?.kind === 'calc' ? !landing : canPopOut(note));
  useEffect(() => { if (out && !stay) closePopOut(); }, [out, stay]);
  useEffect(() => {
    window.addEventListener('pagehide', closePopOut);
    return () => window.removeEventListener('pagehide', closePopOut);
  }, []);
  if (!out || !stay) return null;
  const page = out.kind === 'calc' ? <PopOutCalc win={out.win} /> : note ? <Suspense fallback={null}><NotePage key={note.id} note={note} win={out.win} /></Suspense> : null;
  return createPortal(page, out.win.document.body);
}
