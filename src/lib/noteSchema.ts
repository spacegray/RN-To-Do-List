import { Extension, Mark, Node } from '@tiptap/core';
import { Bold } from '@tiptap/extension-bold';
import { Document } from '@tiptap/extension-document';
import { Italic } from '@tiptap/extension-italic';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Strike } from '@tiptap/extension-strike';
import { Text } from '@tiptap/extension-text';
import { Placeholder, UndoRedo } from '@tiptap/extensions';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { ALIGNS, HILITES, SIZES, TONES } from './noteFormat';

/*
 * What a note can contain: lines of text, each aligned one way, with the marks from lib/noteFormat. Anything else that's
 * pasted in (outside fonts, colors, images, headings) has no place here, so the editor drops it and keeps the words.
 */

/** A mark with one named value, e.g. a color. Only our own `data-` names are read back, never someone else's styles. */
const named = (name: string, values: readonly string[]) => Mark.create({
  name,
  addAttributes: () => ({ name: { default: null, parseHTML: (el) => el.getAttribute(`data-${name}`), renderHTML: (a) => ({ [`data-${name}`]: a.name }) } }),
  parseHTML: () => values.map((v) => ({ tag: `span[data-${name}="${v}"]` })),
  renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
});

const Line = Paragraph.extend({
  addAttributes: () => ({
    align: {
      default: 'left',
      parseHTML: (el) => { const a = el.getAttribute('data-align') ?? el.style.textAlign; return (ALIGNS as readonly string[]).includes(a) ? a : 'left'; },
      renderHTML: (a) => (a.align === 'left' ? {} : { 'data-align': a.align }),
    },
  }),
});

/** Line breaks inside a pasted paragraph; saved as separate lines. */
const Break = Node.create({
  name: 'hardBreak', group: 'inline', inline: true, selectable: false,
  parseHTML: () => [{ tag: 'br' }],
  renderHTML: () => ['br'],
  renderText: () => '\n',
});

const Keys = Extension.create({
  name: 'noteKeys',
  addKeyboardShortcuts() { return { 'Shift-Enter': () => this.editor.commands.splitBlock() }; },
});

export const extensions = (placeholder: string) => [
  Document, Line, Text, Break, Bold, Italic, Strike, UndoRedo, Keys,
  named('size', SIZES), named('tone', TONES), named('hilite', HILITES),
  Placeholder.configure({ placeholder }),
];

/**
 * Changes the selected letters to upper or lower case, keeping their formatting and the selection. With nothing
 * selected, it changes the word the cursor is in. Null when there's nothing to change.
 */
export function changeCase(state: EditorState, to: 'upper' | 'lower'): Transaction | null {
  let { from, to: end } = state.selection;
  const { $from, empty } = state.selection;
  if (empty) {
    // one placeholder character for anything that isn't text, so positions line up
    const line = $from.parent.textBetween(0, $from.parent.content.size, '\n', '\n');
    const at = $from.parentOffset;
    from -= /[\p{L}\p{M}\p{N}'’]*$/u.exec(line.slice(0, at))![0].length;
    end += /^[\p{L}\p{M}\p{N}'’]*/u.exec(line.slice(at))![0].length;
  }
  const edits: { from: number; to: number; text: string; marks: Parameters<typeof state.schema.text>[1] }[] = [];
  state.doc.nodesBetween(from, end, (node, pos) => {
    if (!node.isText) return;
    const a = Math.max(from, pos), b = Math.min(end, pos + node.nodeSize);
    const old = node.text!.slice(a - pos, b - pos);
    const text = to === 'upper' ? old.toLocaleUpperCase() : old.toLocaleLowerCase();
    if (text !== old) edits.push({ from: a, to: b, text, marks: node.marks });
  });
  if (!edits.length) return null;
  const tr = state.tr;
  // last first: "ß" becomes "SS", so a change can move everything after it
  let grown = 0;
  for (const e of edits.reverse()) { tr.replaceWith(e.from, e.to, state.schema.text(e.text, e.marks)); grown += e.text.length - (e.to - e.from); }
  const cursor = Math.min(state.selection.from, end + grown);
  return tr.setSelection(empty ? TextSelection.create(tr.doc, cursor) : TextSelection.create(tr.doc, from, end + grown));
}
