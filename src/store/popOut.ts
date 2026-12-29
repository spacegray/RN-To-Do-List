import { Platform } from 'react-native';
import { create } from 'zustand';
import { canPopOut, withFullUrls } from '../lib/popOut';
import { useNotes } from './notes';
import { flushPersisted } from './persist';
import { useUI } from './ui';

/*
 * A note in its own small window (web, computers). Chrome and Edge keep it on top of other apps; elsewhere it's a normal
 * small window. The window has no app of its own: this page draws into it (see NotePopOut.web.tsx), so what's typed there
 * goes straight to the same note, and it closes when this page does.
 */

type PopOut = { id: string; win: Window };
export const usePopOut = create<{ out: PopOut | null }>()(() => ({ out: null }));

type OnTop = { requestWindow: (size: { width: number; height: number }) => Promise<Window> };
const onTop = () => (globalThis as { documentPictureInPicture?: OnTop }).documentPictureInPicture;

/** Computers only: phones and tablets have no small windows. */
export const hasPopOut = Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

/** The app's fonts, for a window that starts with none. */
export function copyFonts(to: Document) {
  let css = '';
  for (const sheet of Array.from(document.styleSheets)) {
    try { for (const r of Array.from(sheet.cssRules)) if (r instanceof CSSFontFaceRule) css += withFullUrls(r.cssText, document.baseURI); } catch { /* another site's sheet */ }
  }
  let el = to.getElementById('fonts');
  if (!el) { el = to.createElement('style'); el.id = 'fonts'; to.head.appendChild(el); }
  el.textContent = css;
}

/** The window's own title bar and its place in the taskbar. */
export const nameWindow = (win: Window, title: string) => { win.document.title = `${title.trim() || 'Note'} · Plan & Figure`; };

export function closePopOut() {
  const { out } = usePopOut.getState();
  if (!out) return;
  usePopOut.setState({ out: null });
  out.win.close();
  const notes = useNotes.getState();
  if (notes.editingId !== out.id) notes.pruneEmpty(out.id);
  flushPersisted();
}

/** Opens the note in its own window. Has to be called straight from a click, or the browser refuses. */
export async function popOutNote(id: string): Promise<boolean> {
  closePopOut();
  const size = { width: 380, height: 440 };
  let win: Window | null = null;
  try { win = (await onTop()?.requestWindow(size)) ?? null; } catch { /* try a normal window */ }
  if (!win) {
    win = window.open('', '_blank', `popup,width=${size.width},height=${size.height}`);
    // an empty window can be swapped for a fresh one a moment later; writing a page into it settles that
    win?.document.write('<!doctype html><html><head></head><body></body></html>');
    win?.document.close();
  }
  if (!win) { useUI.getState().showToast({ message: 'Your browser blocked the pop-out. Allow pop-ups for this site and try again.' }); return false; }
  const own = win;
  own.document.documentElement.lang = document.documentElement.lang || 'en';
  copyFonts(own.document);
  own.addEventListener('pagehide', () => { if (usePopOut.getState().out?.win === own) closePopOut(); });
  // it may have changed while the window was opening
  if (!canPopOut(useNotes.getState().notes.find((n) => n.id === id))) { own.close(); return false; }
  usePopOut.setState({ out: { id, win: own } });
  own.focus();
  return true;
}
