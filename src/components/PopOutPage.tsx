import { useEffect, type CSSProperties } from 'react';
import { useTheme } from '../theme/useTheme';
import { useLook } from '../theme/look';
import { font } from '../theme/tokens';
import { useNotes, type Note } from '../store/notes';
import { closePopOut, copyFonts, nameWindow } from '../store/popOut';
import { LINE, useRuled } from './PlainBody';
import { noteVars, textCss, useRichEditor } from './noteEditing';

/*
 * A note in its pop-out window: title, text and the three formats people reach for. Plain elements with their own styles,
 * because the app's style sheet lives in the other window. The app's page is usually hidden while this is used, and
 * hidden pages get no animation frames, so nothing here may wait for one (the editor's own `focus` command does).
 */
export function PopOutPage({ note, win }: { note: Note; win: Window }) {
  const c = useTheme();
  const lines = useRuled(c.rule);
  const look = useLook((s) => s.look);
  const { update, open } = useNotes.getState();
  const { host, editor } = useRichEditor({
    body: note.body, format: note.format, onChange: (patch) => update(note.id, patch), placeholder: note.calc ? 'Write a note under it…' : 'Write anything…',
  });
  useEffect(() => { copyFonts(win.document); }, [win, look]);
  useEffect(() => { nameWindow(win, note.title); }, [win, note.title]);
  const toEnd = () => { if (editor) { editor.commands.setTextSelection(editor.state.doc.content.size); editor.view.focus(); } };
  useEffect(() => {
    if (!editor) return;
    editor.commands.setTextSelection(editor.state.doc.content.size);
    editor.view.focus();
  }, [editor]);

  const mark = (name: string, label: string, letter: string, style: CSSProperties) => (
    <button type="button" className="tool" aria-label={label} title={label} aria-pressed={!!editor?.isActive(name)}
      onMouseDown={(e) => e.preventDefault()} onClick={() => { editor?.commands.toggleMark(name); editor?.view.focus(); }}><span style={style}>{letter}</span></button>
  );
  const photos = note.photos?.length ?? 0;
  return (
    <div className="pop" style={{ ...noteVars(c), background: c.paper, color: c.ink, colorScheme: c.mode }}>
      <style>{css() + textCss()}</style>
      <div className="top">
        <input className="title" value={note.title} placeholder="Title" aria-label="Note title" onChange={(e) => update(note.id, { title: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); toEnd(); } }} />
        <button type="button" className="back" onClick={() => { const { id } = note; open(id); closePopOut(); window.focus(); }}>Open in app</button>
      </div>
      <div className="tools" role="toolbar" aria-label="Formatting">
        {mark('bold', 'Bold', 'B', { fontFamily: font.black })}
        {mark('italic', 'Italic', 'I', { fontStyle: 'italic' })}
        {mark('strike', 'Cross out', 'S', { textDecoration: 'line-through' })}
        <span className="say">{photos ? `${photos} ${photos === 1 ? 'photo' : 'photos'} in the app` : 'Saves as you type'}</span>
      </div>
      {note.calc ? <div className="calc" aria-label="Saved from Calc">{note.calc.map((l, i) => <div key={i}>{l.expr} = <b>{l.result}</b></div>)}</div> : null}
      <div className="page" style={lines as CSSProperties} onClick={(e) => { if (e.target === e.currentTarget) toEnd(); }}>
        <div ref={host} className="host" />
      </div>
    </div>
  );
}

const css = () => `
html, body { margin: 0; height: 100%; }
.pop { position: fixed; inset: 0; box-sizing: border-box; display: flex; flex-direction: column; padding: 10px 14px 12px; }
.top { display: flex; align-items: center; gap: 8px; }
.title { all: unset; flex: 1; min-width: 0; font: 20px/30px ${font.black}; color: var(--ink); }
.title::placeholder { color: var(--muted); }
.back, .tool { all: unset; box-sizing: border-box; cursor: pointer; flex: none; height: 34px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; color: var(--ink); }
.back { padding: 0 11px; border: 1.5px solid var(--rule); font: 13px/18px ${font.bold}; }
.tool { min-width: 34px; font: 16px/20px ${font.bold}; }
.back:hover, .tool:hover { background: var(--rule); }
.tool[aria-pressed=true] { background: var(--ink); color: var(--inverse); }
.back:focus-visible, .tool:focus-visible { outline: 3px solid var(--focus); outline-offset: -1px; }
.tools { display: flex; align-items: center; gap: 2px; margin: 4px 0 6px -8px; }
.say { margin-left: auto; font: 13px/18px ${font.medium}; color: var(--muted); }
.calc { flex: none; max-height: 72px; overflow-y: auto; border: 1.5px dashed var(--rule); border-radius: 8px; padding: 6px 10px; margin-bottom: 8px; font: 13px/20px ${font.mono}; }
.calc b { font-family: ${font.monoBold}; font-weight: normal; }
.page { flex: 1 1 0; min-height: ${LINE * 2}px; overflow-y: auto; cursor: text; }
.host { min-height: 100%; }
`;
