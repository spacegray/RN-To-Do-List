import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Editor } from '@tiptap/core';
import { Slice, Fragment } from '@tiptap/pm/model';
import { extensions } from '../lib/noteSchema';
import { fromDoc, toDoc, type DocNode } from '../lib/noteFormat';
import { font, noteInk, type ThemeColors } from '../theme/tokens';
import { LINE, type NoteBodyProps } from './PlainBody';

/* The formatting editor itself, shared by the note's page and its pop-out window. Only RichBody's download may import this. */

const signature = (body: string, format: unknown) => `${JSON.stringify(format ?? null)}\n${body}`;

/** An editor for a note's text, inside the element `host` is given to. It keeps up with edits made elsewhere. */
export function useRichEditor({ body, format, onChange, placeholder }: Pick<NoteBodyProps, 'body' | 'format' | 'onChange' | 'placeholder'>) {
  const host = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [, redraw] = useState(0);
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

  return { host, editor };
}

/** The colors `textCss` uses, as CSS variables. */
export const noteVars = (c: ThemeColors) => {
  const ink = noteInk[c.mode];
  return {
    '--ink': c.ink, '--inverse': c.inverseInk, '--muted': c.muted, '--rule': c.rule, '--focus': c.violet,
    ...Object.fromEntries([...Object.entries(ink.tone).map(([k, v]) => [`--tone-${k}`, v]), ...Object.entries(ink.hilite).map(([k, v]) => [`--hi-${k}`, v])]),
  } as CSSProperties;
};

/** How the text looks. Worked out while drawing, so the fonts are the look's. */
export const textCss = () => `.note-text { outline: none; min-height: 100%; box-sizing: border-box; color: var(--ink); font: 18px/${LINE}px ${font.medium}; overflow-wrap: anywhere; }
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
`;
