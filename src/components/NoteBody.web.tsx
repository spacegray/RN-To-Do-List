import { Component, lazy, Suspense, useImperativeHandle, useRef, type ReactNode } from 'react';
import { PlainBody, type NoteBodyHandle, type NoteBodyProps } from './PlainBody';

/*
 * The editor is its own download, fetched once the app is idle: the first screen doesn't wait for it, and it's normally
 * there before a note is opened.
 */
const load = () => import('./RichBody');
const RichBody = lazy(load);
export const preloadNoteBody = () => { load().catch(() => {}); };

/** If the editor can't be downloaded, the note still opens as plain text. */
class OrPlain extends Component<{ plain: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.plain : this.props.children; }
}

export function NoteBody({ ref, ...props }: NoteBodyProps) {
  const inner = useRef<NoteBodyHandle>(null);
  const waiting = useRef(false);
  useImperativeHandle(ref, () => ({
    focusEnd: () => { if (inner.current) inner.current.focusEnd(); else waiting.current = true; },
    insert: (text) => inner.current?.insert(text),
  }), []);
  // asked to focus before the editor had arrived: do it when it does
  const attach = (h: NoteBodyHandle | null) => {
    inner.current = h;
    if (h && waiting.current) { waiting.current = false; h.focusEnd(); }
  };
  return (
    <OrPlain plain={<PlainBody {...props} ref={attach} />}>
      <Suspense fallback={null}><RichBody {...props} ref={attach} /></Suspense>
    </OrPlain>
  );
}
