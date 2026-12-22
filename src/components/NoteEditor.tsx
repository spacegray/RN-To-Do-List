import { useEffect, useRef } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView, useWindowDimensions, type TextInputInstance } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Bouncy } from './Bouncy';
import { Bell } from './Icons';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke, type } from '../theme/tokens';
import { useNotes } from '../store/notes';
import { useUI } from '../store/ui';
import { useEscape } from '../lib/useEscape';
import { useVisibleArea } from '../lib/useVisibleArea';
import { tapeToText } from '../lib/calc';
import { formatDue } from '../lib/parseTask';

function presets(now = new Date()) {
  const hour = new Date(now.getTime() + 3600000); hour.setSeconds(0, 0);
  const tonight = new Date(now); tonight.setHours(20, 0, 0, 0);
  if (tonight <= now) tonight.setDate(tonight.getDate() + 1);
  const morning = new Date(now); morning.setDate(morning.getDate() + 1); morning.setHours(9, 0, 0, 0);
  return [
    { label: 'In 1 hour', at: hour.getTime() },
    { label: tonight.getDate() === now.getDate() ? 'Tonight 8 pm' : 'Tomorrow 8 pm', at: tonight.getTime() },
    { label: 'Tomorrow 9 am', at: morning.getTime() },
  ];
}

/** The page for writing a note, under a saved calculation if there is one: full screen on phones, a sheet elsewhere. */
export function NoteEditor({ id }: { id: string }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const note = useNotes((s) => s.notes.find((n) => n.id === id));
  const { update, open, togglePin, setReminder, remove, undoRemove, pruneEmpty } = useNotes.getState();
  const showToast = useUI((s) => s.showToast);
  const titleRef = useRef<TextInputInstance>(null);
  const bodyRef = useRef<TextInputInstance>(null);

  // focus after the sheet has slid in (autoFocus during the animation is unreliable on the web)
  useEffect(() => {
    const t = setTimeout(() => {
      const n = useNotes.getState().notes.find((x) => x.id === id);
      if (!n) return;
      if (n.calc) {
        bodyRef.current?.focus();
        // write after what's already there (a saved conversion starts with its rate), not in front of it
        const end = n.body.length;
        if (Platform.OS === 'web') (bodyRef.current as unknown as HTMLTextAreaElement | null)?.setSelectionRange(end, end);
        else bodyRef.current?.setSelection(end, end);
      }
      else if (!n.title) titleRef.current?.focus();
    }, 380);
    return () => clearTimeout(t);
  }, [id]);

  const close = () => { pruneEmpty(id); open(null); };

  useEscape(close);

  const { width, height } = useWindowDimensions();
  const area = useVisibleArea();
  const phone = width < 600;

  if (!note) return null;
  const web = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;
  // phones get the whole screen for writing (above the keyboard, on the web); wider screens a tall sheet
  const room = area ? { top: area.top, height: area.height } : { top: 0, bottom: 0 };
  const sheetSize = phone ? { flex: 1 } : { height: Math.min((area?.height ?? height) * 0.88, 720) };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close note" accessibilityRole="button" />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.kav, room]} pointerEvents="box-none">
        <Animated.View
          entering={SlideInDown.springify().damping(20)}
          exiting={SlideOutDown.duration(220)}
          style={[styles.sheet, sheetSize, phone ? { paddingTop: insets.top + 8 } : styles.sheetWide, { backgroundColor: c.paper, borderColor: c.edge, paddingBottom: Math.max(insets.bottom, 8) }]}
        >
          <View style={styles.top}>
            <Bouncy onPress={() => togglePin(id)} accessibilityRole="button" aria-pressed={note.pinned} style={[styles.small, { borderColor: c.edge, backgroundColor: note.pinned ? c.ink : c.card }]}>
              <Text style={[styles.smallText, { color: note.pinned ? c.inverseInk : c.ink }]}>{note.pinned ? 'Pinned' : 'Pin'}</Text>
            </Bouncy>
            <Bouncy onPress={() => { remove(id); showToast({ message: 'Note deleted', action: { label: 'Undo', run: undoRemove } }); }}
              accessibilityRole="button" style={[styles.small, { borderColor: c.edge, backgroundColor: c.card }]}>
              <Text style={[styles.smallText, { color: c.danger }]}>Delete</Text>
            </Bouncy>
            <Bouncy onPress={close} accessibilityRole="button" accessibilityLabel="Done" style={[styles.small, { borderColor: c.edge, backgroundColor: c.lime, marginLeft: 'auto' }]}>
              <Text style={[styles.smallText, { color: c.onAccent }]}>Done</Text>
            </Bouncy>
          </View>

          <TextInput
            value={note.title}
            onChangeText={(title) => update(id, { title })}
            placeholder="Title"
            placeholderTextColor={c.muted}
            accessibilityLabel="Note title"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => bodyRef.current?.focus()}
            ref={titleRef}
            style={[type.title, styles.title, { color: c.ink }, web]}
          />
          {note.calc ? (
            <View style={[styles.calc, { borderColor: c.edge, backgroundColor: c.bg }]}>
              <View style={styles.calcHead}>
                <Text style={[type.label, { color: c.muted }]}>Saved from Calc</Text>
                <Bouncy hitSlop={12} onPress={async () => { await Clipboard.setStringAsync(tapeToText(note.calc!)); showToast({ message: 'Calculation copied' }); }}
                  accessibilityRole="button" accessibilityLabel="Copy calculation">
                  <Text style={[type.label, { color: c.violet }]}>Copy</Text>
                </Bouncy>
              </View>
              {/* a long tape scrolls inside its own box, so it never pushes the writing area off the screen */}
              <ScrollView style={{ maxHeight: phone ? 88 : 154 }} nestedScrollEnabled>
                {note.calc.map((l, i) => (
                  <Text key={i} style={[styles.calcLine, { color: c.ink }]} selectable>{l.expr} = <Text style={{ fontFamily: font.monoBold }}>{l.result}</Text></Text>
                ))}
              </ScrollView>
            </View>
          ) : null}
          <TextInput
            value={note.body}
            onChangeText={(body) => update(id, { body })}
            placeholder={note.calc ? 'Write a note under it…' : 'Write anything…'}
            placeholderTextColor={c.muted}
            multiline
            ref={bodyRef}
            accessibilityLabel="Note text"
            textAlignVertical="top"
            style={[styles.body, { color: c.ink }, web, ruled(c.rule)]}
          />

          <View style={[styles.reminders, { borderColor: c.rule }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips} accessibilityLabel="Reminder">
              {note.reminder ? (
                <Bouncy onPress={() => setReminder(id, null)} accessibilityRole="button" accessibilityLabel={`Reminder ${formatDue(note.reminder)}. Clear it`}
                  style={[styles.chip, { borderColor: c.edge, backgroundColor: c.lime }]}>
                  <Bell size={15} color={c.onAccent} />
                  <Text style={[styles.smallText, { color: c.onAccent }]}>{formatDue(note.reminder)}  ✕</Text>
                </Bouncy>
              ) : (
                <View style={styles.bell}><Bell size={18} color={c.muted} /><Text style={[type.label, { color: c.muted }]}>Remind me</Text></View>
              )}
              {presets().filter((p) => p.at !== note.reminder).map((p) => (
                <Bouncy key={p.label} onPress={() => { setReminder(id, p.at); showToast({ message: `Reminder set for ${formatDue(p.at)}`, tone: 'reminder' }); }}
                  accessibilityRole="button" accessibilityLabel={`Remind me: ${p.label}`} style={[styles.chip, { borderColor: c.edge, backgroundColor: c.card }]}>
                  <Text style={[styles.smallText, { color: c.ink }]}>{p.label}</Text>
                </Bouncy>
              ))}
            </ScrollView>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const LINE = 28;
/** Notebook lines that scroll with the text. Web only: a native text field can't draw them behind its own scrolling text. */
const ruled = (rule: string) => (Platform.OS === 'web' ? ({
  backgroundImage: `linear-gradient(to bottom, transparent ${LINE - 1}px, ${rule} ${LINE - 1}px)`,
  backgroundSize: `100% ${LINE}px`, backgroundAttachment: 'local',
} as object) : null);

const styles = StyleSheet.create({
  kav: { position: 'absolute', left: 0, right: 0, justifyContent: 'flex-end' },
  sheet: { width: '100%', alignSelf: 'center', paddingHorizontal: 18 },
  sheetWide: { maxWidth: 640, borderWidth: stroke, borderBottomWidth: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 24, paddingTop: 18 },
  top: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  small: { minHeight: 44, paddingHorizontal: 16, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  smallText: { fontFamily: font.bold, fontSize: 13 },
  title: { paddingVertical: 8 },
  calc: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginTop: 4, marginBottom: 8 },
  calcHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  calcLine: { fontFamily: font.mono, fontSize: 14, lineHeight: 22 },
  body: { flex: 1, minHeight: LINE * 3, fontFamily: font.medium, fontSize: 17, lineHeight: LINE, paddingTop: 0, paddingBottom: 0, paddingHorizontal: 0 },
  reminders: { borderTopWidth: 1.5, marginHorizontal: -18, paddingTop: 8 },
  chips: { gap: 8, paddingHorizontal: 18, alignItems: 'center' },
  chip: { minHeight: 44, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 6 },
  bell: { flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 4 },
});

/** Rendered once at the app root so the sheet and its scrim cover the tab bar. */
export function NoteEditorHost() {
  const id = useNotes((s) => s.editingId);
  return id ? <NoteEditor key={id} id={id} /> : null;
}
