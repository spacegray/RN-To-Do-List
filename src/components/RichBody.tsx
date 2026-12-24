import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Editor } from '@tiptap/core';
import { Slice, Fragment } from '@tiptap/pm/model';
import { changeCase, extensions } from '../lib/noteSchema';
import { fromDoc, toDoc, type Align, type DocNode } from '../lib/noteFormat';
import { useEscape } from '../lib/useEscape';
import { useTheme } from '../theme/useTheme';
import { font, noteInk, stroke } from '../theme/tokens';
import { MicButton } from './MicButton';
import { FramedPhoto } from './NotePhotos';
import { canListen } from '../lib/speech';
import { AlignIcon, BackIcon, HighlighterIcon } from './Icons';
import { LINE, ruled, type NoteBodyProps } from './PlainBody';

/** The note's text with formatting (web). Loaded on its own by NoteBody.web.tsx. */

type Choice = { label: string; on: boolean; run: () => void; show: ReactNode; swatch?: boolean };
type Menu = 'size' | 'tone' | 'hilite' | 'align';
const title = (s: string) => s[0].toUpperCase() + s.slice(1);
const signature = (body: string, format: unknown) => `${JSON.stringify(format ?? null)}\n${body}`;

export default function RichBody({ body, format, onChange, placeholder, phone, id, photos, ref }: NoteBodyProps) {
  const c = useTheme();
  const ink = noteInk[c.mode];
  const host = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [, redraw] = useState(0);
  const heard = useRef('');
  const [menu, setMenu] = useState<Menu | null>(null);
  const latest = useRef({ body, format, onChange });
  /** what the editor last held, to tell its own edits from ones that arrive from another tab or device */
  const held = useRef(signature(body, format));
  useLayoutEffect(() => { latest.current = { body, format, onChange }; });

  useEffect(() => {
    const e = new Editor({
      element: host.current!,
      extensions: extensions(placeholder),
      content: toDoc(latest.current.body, latest.current.format),
      // typing "*" or "**" stays what was typed
      enableInputRules: false,
      enablePasteRules: false,
      coreExtensionOptions: { clipboardTextSerializer: { blockSeparator: '\n' } },
      editorProps: {
        attributes: { class: 'note-text', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Note text' },
        // plain text: one line each, blank lines kept
        clipboardTextParser: (text, _context, _plain, view) => {
          const { nodes, text: make } = view.state.schema;
          return new Slice(Fragment.from(text.split(/\r\n?|\n/).map((t) => nodes.paragraph.create(null, t ? make.call(view.state.schema, t) : null))), 1, 1);
        },
      },
      onUpdate: ({ editor: ed }) => {
        const next = fromDoc(ed.getJSON() as DocNode);
        held.current = signature(next.body, next.format);
        latest.current.onChange(next);
      },
      onTransaction: () => redraw((n) => n + 1),
    });
    setEditor(e);
    return () => e.destroy();
    // one editor per open note; later changes to the note go through the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the note changed somewhere else while it's open
  useEffect(() => {
    if (!editor || held.current === signature(body, format)) return;
    held.current = signature(body, format);
    const { from, to } = editor.state.selection;
    editor.commands.setContent(toDoc(body, format), { emitUpdate: false });
    const max = editor.state.doc.content.size;
    editor.commands.setTextSelection({ from: Math.min(from, max), to: Math.min(to, max) });
  }, [editor, body, format]);

  // spoken words go in at the cursor (at the end if the note was never tapped), keeping the formatting there
  const insert = useCallback((text: string) => {
    if (!editor || !text) return;
    const { state } = editor;
    const { from, to } = state.selection;
    const before = state.doc.textBetween(Math.max(0, from - 1), from, '\n');
    editor.view.dispatch(state.tr.insertText(before && !/\s/.test(before) ? ` ${text}` : text, from, to).scrollIntoView());
  }, [editor]);
  useImperativeHandle(ref, () => ({
    focusEnd: () => { editor?.commands.focus('end'); },
    insert,
  }), [editor, insert]);
  useEscape(() => setMenu(null), menu != null);

  const has = (name: string, attrs?: object) => !!editor?.isActive(name, attrs);
  const value = (name: string) => (editor?.getAttributes(name).name as string | undefined) ?? null;
  const toggle = (name: string) => () => { editor?.chain().focus().toggleMark(name).run(); };
  const set = (name: string, v: string | null) => () => {
    const chain = editor?.chain().focus();
    if (v) chain?.setMark(name, { name: v }).run(); else chain?.unsetMark(name).run();
  };
  const recase = (to: 'upper' | 'lower') => () => {
    if (!editor) return;
    const tr = changeCase(editor.state, to);
    if (tr) editor.view.dispatch(tr);
    editor.view.focus();
  };
  const align = (editor?.getAttributes('paragraph').align as Align | undefined) ?? 'left';

  const letter = (px: number, style?: CSSProperties) => <span style={{ fontSize: px, ...style }}>A</span>;
  const sizes: Choice[] = [
    { label: 'Small text', on: has('size', { name: 'small' }), run: set('size', 'small'), show: letter(13) },
    { label: 'Normal text', on: !!editor && !value('size'), run: set('size', null), show: letter(17) },
    { label: 'Large text', on: has('size', { name: 'large' }), run: set('size', 'large'), show: letter(22) },
  ];
  const dot = (fill: string) => <span className="note-dot" style={{ background: fill }} />;
  const tones: Choice[] = [
    { label: 'Default color', on: !!editor && !value('tone'), run: set('tone', null), show: dot(c.ink), swatch: true },
    ...Object.entries(ink.tone).map(([k, v]) => ({ label: title(k), on: has('tone', { name: k }), run: set('tone', k), show: dot(v), swatch: true })),
  ];
  const hilites: Choice[] = [
    { label: 'No highlight', on: !!editor && !value('hilite'), run: set('hilite', null), show: <span className="note-dot note-none" />, swatch: true },
    ...Object.entries(ink.hilite).map(([k, v]) => ({ label: `${title(k === 'sun' ? 'yellow' : k === 'sky' ? 'blue' : k)} highlight`, on: has('hilite', { name: k }), run: set('hilite', k), show: dot(v), swatch: true })),
  ];
  const aligns: Choice[] = (['left', 'center', 'right'] as const).map((a) => ({
    label: `Align ${a}`, on: align === a, run: () => { editor?.chain().focus().updateAttributes('paragraph', { align: a }).run(); }, show: <AlignIcon to={a} color="currentColor" />,
  }));
  const menus: Record<Menu, Choice[]> = { size: sizes, tone: tones, hilite: hilites, align: aligns };
  const menuName: Record<Menu, string> = { size: 'Text size', tone: 'Text color', hilite: 'Highlighter', align: 'Alignment' };

  const button = (b: Choice) => (
    <button key={b.label} type="button" aria-label={b.label} title={b.label} aria-pressed={b.on} onClick={b.run} className={b.swatch ? 'note-btn note-swatch' : 'note-btn'}>{b.show}</button>
  );
  const opener = (m: Menu, show: ReactNode) => (
    <button key={m} type="button" aria-label={menuName[m]} title={menuName[m]} aria-expanded={menu === m} onClick={() => setMenu(menu === m ? null : m)} className="note-btn">{show}</button>
  );
  const toneNow = value('tone') as keyof typeof ink.tone | null;
  const hiliteNow = value('hilite') as keyof typeof ink.hilite | null;
  const line = <span className="note-sep" />;

  const [guess, setGuess] = useState('');
  const written = useRef('');
  const mic = (
    <MicButton label="Speak into this note" size={phone ? 40 : 38} onStart={() => { written.current = ''; if (editor && !editor.isFocused && editor.state.selection.to <= 1) editor.commands.setTextSelection(editor.state.doc.content.size); }}
      onText={({ settled, guess: g }) => {
        // settled words are written as they come; the rest shows above the bar until it settles
        if (settled.length > written.current.length) { insert(settled.slice(written.current.length).trim()); written.current = settled; }
        setGuess(g);
        heard.current = g;
      }}
      onStop={() => { insert(heard.current); heard.current = ''; setGuess(''); }} />
  );
  const main = (
    <>
      {mic}
      {canListen ? line : null}
      {button({ label: 'Bold', on: has('bold'), run: toggle('bold'), show: <span style={{ fontFamily: font.black }}>B</span> })}
      {button({ label: 'Italic', on: has('italic'), run: toggle('italic'), show: <span style={{ fontStyle: 'italic' }}>I</span> })}
      {button({ label: 'Cross out', on: has('strike'), run: toggle('strike'), show: <span style={{ textDecoration: 'line-through' }}>S</span> })}
      {line}
      {phone ? opener('size', <span>{letter(13)}{letter(19)}</span>) : sizes.map(button)}
      {opener('tone', letter(16, { lineHeight: '17px', borderBottom: `4px solid ${toneNow ? ink.tone[toneNow] : 'currentColor'}` }))}
      {opener('hilite', <HighlighterIcon color="currentColor" tip={hiliteNow ? ink.hilite[hiliteNow] : ink.hilite.lime} />)}
      {line}
      {phone ? opener('align', <AlignIcon to={align} color="currentColor" />) : aligns.map(button)}
      {phone ? null : line}
      {button({ label: 'UPPERCASE', on: false, run: recase('upper'), show: <span style={{ fontSize: 14 }}>AA</span> })}
      {button({ label: 'lowercase', on: false, run: recase('lower'), show: <span style={{ fontSize: 14 }}>aa</span> })}
    </>
  );
  const choices = menu ? (
    <div className="note-bar" role="group" aria-label={menuName[menu]}>
      {phone ? <button type="button" aria-label="Back to formatting" className="note-btn" onClick={() => setMenu(null)}><BackIcon color="currentColor" /></button> : <span className="note-name">{menuName[menu]}</span>}
      {menus[menu].map(button)}
    </div>
  ) : null;
  // pressing a button must not take the cursor (or a phone's keyboard) away from the text
  const bar = (
    <div role="toolbar" aria-label="Formatting" onMouseDown={(e) => e.preventDefault()} className={phone ? 'note-tools note-phone' : 'note-tools'}>
      {guess ? <div className="note-guess" aria-live="polite">{guess}…</div> : null}
      {/* kept while a menu is open, so the microphone isn't cut off */}
      <div className="note-bar" style={phone && menu ? { display: 'none' } : undefined}>{main}</div>
      {choices}
    </div>
  );

  const vars = {
    '--ink': c.ink, '--inverse': c.inverseInk, '--muted': c.muted, '--rule': c.rule, '--focus': c.violet,
    ...Object.fromEntries([...Object.entries(ink.tone).map(([k, v]) => [`--tone-${k}`, v]), ...Object.entries(ink.hilite).map(([k, v]) => [`--hi-${k}`, v])]),
  } as CSSProperties;
  return (
    <div style={{ ...vars, display: 'flex', flexDirection: 'column', flex: '1 1 0', minHeight: 0 }}>
      <style>{css()}</style>
      {phone ? null : bar}
      <div className="note-page" style={ruled(c.rule) as CSSProperties} onClick={(e) => { if (e.target === e.currentTarget) editor?.commands.focus('end'); }}>
        {/* wide pages: the text runs beside them; phones: one under the other, above the text. Full-width ones
            come first, or they'd push the text away from the others. */}
        {photos?.map((p, i) => ({ p, i })).sort((x, y) => Number(y.p.frame === 'full') - Number(x.p.frame === 'full')).map(({ p, i }) => (
          <div key={p.id} className={p.frame === 'full' ? 'note-photo note-photo-full' : 'note-photo'}><FramedPhoto note={id} photo={p} index={i} width="100%" /></div>
        ))}
        <div ref={host} className="note-host" />
      </div>
      {phone ? bar : null}
    </div>
  );
}

/** worked out while drawing, so the fonts are the look's */
const css = () => `
.note-page { flex: 1 1 0; min-height: ${LINE * 3}px; overflow-y: auto; cursor: text; }
.note-host { min-height: 100%; }
.note-photo { float: right; clear: right; width: 240px; margin: 4px 6px 18px 22px; }
.note-photo-full { float: none; clear: both; width: auto; margin: 0 0 18px; }
@media (max-width: 599px) { .note-photo { float: none; width: min(240px, 76%); margin: 4px auto 18px; } .note-photo-full { width: auto; margin: 0 0 18px; } }
.note-text { outline: none; min-height: 100%; box-sizing: border-box; color: var(--ink); font: 18px/${LINE}px ${font.medium}; overflow-wrap: anywhere; }
.note-text ::selection { background: color-mix(in srgb, var(--focus) 24%, transparent); }
.note-text p { margin: 0; min-height: ${LINE}px; }
.note-text p[data-align=center] { text-align: center; }
.note-text p[data-align=right] { text-align: right; }
.note-text strong { font-family: ${font.bold}; font-weight: normal; }
.note-text em { font-style: italic; }
.note-text [data-size] { line-height: 0; }
.note-text [data-size=small] { font-size: 15px; }
.note-text [data-size=large] { font-size: 23px; }
${['violet', 'red', 'green', 'blue', 'gray'].map((t) => `.note-text [data-tone=${t}] { color: var(--tone-${t}); }`).join('\n')}
${['lime', 'pink', 'sun', 'sky'].map((h) => `.note-text [data-hilite=${h}] { background: var(--hi-${h}); border-radius: 3px; }`).join('\n')}
.note-text p.is-editor-empty:first-child::before { content: attr(data-placeholder); color: var(--muted); float: left; height: 0; pointer-events: none; }

.note-guess { font: 16px/22px ${font.medium}; color: var(--muted); padding: 4px 14px; }
.note-tools { flex: none; padding: 2px 0 6px; }
.note-tools.note-phone { padding: 4px 0; border-top: 1.5px solid var(--rule); margin: 0 -18px; }
.note-bar { display: flex; align-items: center; gap: 2px; overflow-x: auto; scrollbar-width: none; }
.note-bar::-webkit-scrollbar { display: none; }
.note-phone .note-bar { padding: 0 10px; }
.note-btn { all: unset; box-sizing: border-box; flex: none; min-width: 38px; height: 38px; padding: 0 6px; display: inline-flex; align-items: center; justify-content: center; border-radius: 999px; border: ${stroke}px solid transparent; color: var(--ink); font: 17px/1 ${font.bold}; cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: manipulation; }
.note-phone .note-btn { min-width: 36px; height: 44px; padding: 0 4px; }
.note-phone .note-sep { margin: 0 2px; }
.note-phone .note-swatch { min-width: 44px; }
.note-btn:hover { border-color: var(--rule); }
.note-btn[aria-pressed=true], .note-btn[aria-expanded=true] { background: var(--ink); color: var(--inverse); }
.note-btn.note-swatch[aria-pressed=true] { background: transparent; border-color: var(--ink); }
.note-btn:focus-visible { outline: 3px solid var(--focus); outline-offset: -1px; }
.note-dot { width: 22px; height: 22px; border-radius: 50%; box-sizing: border-box; }
.note-none { border: 2px solid var(--ink); background: linear-gradient(to top right, transparent 45%, var(--ink) 45%, var(--ink) 55%, transparent 55%); }
.note-sep { flex: none; width: 1.5px; height: 22px; margin: 0 4px; background: var(--rule); }
.note-name { font: 11px/14px ${font.mono}; letter-spacing: 1px; text-transform: uppercase; color: var(--muted); margin: 0 8px 0 4px; }
`;
