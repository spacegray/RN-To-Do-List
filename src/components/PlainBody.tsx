import { useImperativeHandle, useRef, type ReactNode, type Ref } from 'react';
import { Platform, TextInput, type TextInputInstance } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { appendSpoken } from '../lib/speechText';
import { font } from '../theme/tokens';
import { useUI } from '../store/ui';
import { isLedger } from '../theme/look';
import { themed } from '../theme/styles';
import type { NoteFormat } from '../lib/noteFormat';
import type { Photo } from '../lib/photos';

export type NoteBodyHandle = { /** cursor after the last character */ focusEnd: () => void; /** put words where the cursor is */ insert: (text: string) => void };
export type NoteBodyProps = {
  body: string;
  format: NoteFormat | null | undefined;
  onChange: (next: { body: string; format?: NoteFormat | null }) => void;
  placeholder: string;
  /** phones: the formatting bar sits under the text, by the keyboard; elsewhere above it */
  phone: boolean;
  /** the note this is, and its photos */
  id: string;
  photos?: Photo[] | null;
  ref?: Ref<NoteBodyHandle>;
};

export const LINE = 28;

/** Lines that scroll with the text: a notebook's, or drafting paper's in Ledger. Web only: a native text field can't draw them behind its own scrolling text. */
export const useRuled = (rule: string) => {
  const minimal = useUI((s) => s.minimal); // a blank page
  if (minimal || Platform.OS !== 'web') return null;
  const line = `linear-gradient(to bottom, transparent ${LINE - 1}px, ${rule} ${LINE - 1}px)`;
  if (!isLedger()) return { backgroundImage: line, backgroundSize: `100% ${LINE}px`, backgroundAttachment: 'local' } as object;
  const small = LINE / 4; // four small squares to a line of writing
  const faint = `color-mix(in srgb, ${rule} 50%, transparent)`;
  const square = (to: string) => `linear-gradient(to ${to}, transparent ${small - 1}px, ${faint} ${small - 1}px)`;
  return { backgroundImage: [line, square('bottom'), square('right')].join(', '), backgroundSize: `100% ${LINE}px, ${small}px ${small}px, ${small}px ${small}px`, backgroundAttachment: 'local' } as object;
};

/** A plain text field: the note on iOS and Android, and on the web if the formatting editor can't load. */
export function PlainBody({ body, onChange, placeholder, ref }: NoteBodyProps): ReactNode {
  const c = useTheme();
  const lines = useRuled(c.rule);
  const input = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => ({
    focusEnd: () => {
      input.current?.focus();
      const end = body.length;
      if (Platform.OS === 'web') (input.current as unknown as HTMLTextAreaElement | null)?.setSelectionRange(end, end);
      else input.current?.setSelection(end, end);
    },
    insert: (text) => onChange({ body: appendSpoken(body, text) }),
  }), [body, onChange]);
  return (
    <TextInput
      value={body}
      onChangeText={(next) => onChange({ body: next })}
      placeholder={placeholder}
      placeholderTextColor={c.muted}
      multiline
      ref={input}
      accessibilityLabel="Note text"
      textAlignVertical="top"
      style={[styles.body, { color: c.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object), lines]}
    />
  );
}

const styles = themed({
  body: { flex: 1, minHeight: LINE * 3, fontFamily: font.medium, fontSize: 18, lineHeight: LINE, paddingTop: 0, paddingBottom: 0, paddingHorizontal: 0 },
});
