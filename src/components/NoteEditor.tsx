import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView, useWindowDimensions, type TextInputInstance } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Bouncy } from './Bouncy';
import { Bell, Collapse, Dots, Expand, Lock, PhotoIcon, Pin, Trash } from './Icons';
import { LockedPanel, lockAndClose } from './NoteLock';
import { ExportButton, SaveButton } from './ExportSheet';
import { NoteBody, preloadNoteBody } from './NoteBody';
import { NoteFormBody } from './NoteFormBody';
import { NoteMeta } from './NoteMeta';
import { AddingPhotos, PhotoRow, usePhotoDrop } from './NotePhotos';
import { canPhoto, pickPhotos, usePhotos } from '../store/photos';
import { readForm, withText } from '../lib/noteForm';
import type { NoteBodyHandle } from './PlainBody';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke, type } from '../theme/tokens';
import { brandKey, themed } from '../theme/styles';
import { useNotes } from '../store/notes';
import { useUI } from '../store/ui';
import { edit, lockNow, passwordFor, removeLock, useVault } from '../store/vault';
import { canLock } from '../lib/noteLock';
import { useEscape } from '../lib/useEscape';
import { useVisibleArea } from '../lib/useVisibleArea';
import { tapeToText } from '../lib/calc';
import { SOCIAL } from '../lib/folders';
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
  // a locked note's text is only here while its password is open
  const secret = useVault((s) => s.plain[id]);
  const { update, open, togglePin, setReminder, remove, undoRemove, pruneEmpty } = useNotes.getState();
  const showToast = useUI((s) => s.showToast);
  const titleRef = useRef<TextInputInstance>(null);
  const bodyRef = useRef<NoteBodyHandle>(null);
  const { width, height } = useWindowDimensions();
  const phone = width < 600;
  const small = useRef(phone);

  // focus after the sheet has slid in (autoFocus during the animation is unreliable on the web)
  useEffect(() => {
    const t = setTimeout(() => {
      const n = useNotes.getState().notes.find((x) => x.id === id);
      if (!n) return;
      // write after what's already there (a saved conversion starts with its rate), not in front of it
      // (on phones that would open the keyboard over it, so there it waits for a tap)
      if (n.locked) return; // it asks for the password first
      if (n.calc) { if (!small.current) bodyRef.current?.focusEnd(); }
      else if (!n.title && !n.body) titleRef.current?.focus();
    }, 380);
    return () => clearTimeout(t);
  }, [id]);

  // a photo on its way keeps an otherwise empty note
  const close = () => { if (!usePhotos.getState().adding[id]) pruneEmpty(id); open(null); };
  usePhotoDrop(id, !!note && !note.locked);

  // full screen: nothing but the page and its formatting bar
  const [full, setFull] = useState(false);
  // phones: pin and delete, and the reminder choices, stay out of the way until asked for
  const [more, setMore] = useState(false);
  const [remind, setRemind] = useState(false);
  useEscape(() => { if (full) setFull(false); else close(); });

  const area = useVisibleArea();
  const from = note?.locked ? secret : note;
  const form = useMemo(() => readForm(from?.form, from?.body ?? ''), [from?.form, from?.body]);

  if (!note) return null;
  const social = note.folder === SOCIAL && !form;
  const shut = !!note.locked && !secret;
  const text = secret && note.locked ? secret : note;
  const lock = () => {
    if (note.locked) { void removeLock(id).then((ok) => ok && showToast({ message: 'Lock removed' })); return; }
    if (note.photos?.length || usePhotos.getState().adding[id]) { showToast({ message: "Photos can't be locked yet. Remove them from this note first." }); return; }
    if (passwordFor(useNotes.getState().notes, useVault.getState().open) === 'open') void lockAndClose(id);
    else useVault.setState({ locking: id });
  };
  const web = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;
  // phones get the whole screen for writing (above the keyboard, on the web); wider screens a tall sheet
  const room = area ? { top: area.top, height: area.height } : { top: 0, bottom: 0 };
  const sheetSize = phone || full ? { flex: 1 } : { height: Math.min((area?.height ?? height) * 0.88, 720) };

  const title = (
          <TextInput
            value={note.title}
            onChangeText={(title) => update(id, { title })}
            placeholder={social ? 'Post title' : 'Title'}
            placeholderTextColor={c.muted}
            accessibilityLabel={social ? 'Post title' : 'Note title'}
            returnKeyType="next"
            submitBehavior="submit"
            editable={!shut}
            onSubmitEditing={() => bodyRef.current?.focusEnd()}
            ref={titleRef}
            style={[type.title, styles.title, { color: c.ink }, form && [styles.titleBox, { borderColor: c.edge, backgroundColor: c.card }], web]}
          />
  );

  const done = (
            <Bouncy onPress={close} accessibilityRole="button" accessibilityLabel="Done" style={[styles.small, { borderColor: c.edge, backgroundColor: phone ? c.card : c.lime }]}>
              <Text style={[styles.smallText, { color: phone ? c.ink : c.onLime }]}>Done</Text>
            </Bouncy>
  );
  const expand = (
            <Bouncy onPress={() => setFull(!full)} accessibilityRole="button" accessibilityLabel={full ? 'Exit full screen' : 'Full screen'} aria-pressed={full}
              style={phone ? [styles.icon, { borderColor: brandKey(c).edge, backgroundColor: brandKey(c).fill }] : [styles.small, styles.fullBtn, { borderColor: c.edge, backgroundColor: c.card }]}>
              {full ? <Collapse size={18} color={phone ? brandKey(c).ink : c.ink} /> : <Expand size={18} color={phone ? brandKey(c).ink : c.ink} />}
              {phone ? null : <Text style={[styles.smallText, { color: c.ink }]}>{full ? 'Exit full screen' : 'Full screen'}</Text>}
            </Bouncy>
  );

  const erase = () => { remove(id); showToast({ message: 'Note deleted', action: { label: 'Undo', run: undoRemove } }); };
  // three icons of one size: they share the row on phones, and sit together at the left elsewhere
  const act = (label: string, press: () => void, icon: ReactNode, fill: string, on?: boolean, alone = !phone) => (
    <Bouncy key={label} onPress={press} accessibilityRole="button" accessibilityLabel={label} aria-pressed={on}
      style={[alone ? styles.icon : styles.third, { borderColor: c.edge, backgroundColor: fill }]}>{icon}</Bouncy>
  );
  const actions = (<>
            {canPhoto && !note.locked ? act('Add a photo', () => pickPhotos(id), <PhotoIcon size={20} color={c.ink} />, c.card) : null}
            {act(note.pinned ? 'Unpin note' : 'Pin note', () => togglePin(id), <Pin size={20} color={note.pinned ? c.inverseInk : c.ink} />, note.pinned ? c.ink : c.card, note.pinned)}
            {canLock() ? act(note.locked ? 'Remove the lock' : 'Lock note', lock, <Lock size={20} open={!!note.locked} color={note.locked ? c.onSoft : c.ink} />, note.locked ? c.soft : c.card) : null}
            {act('Delete note', erase, <Trash size={20} color={c.danger} />, c.card)}
  </>);
  // a locked note only offers this one
  const bin = act('Delete note', erase, <Trash size={20} color={c.danger} />, c.card, undefined, true);

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close note" accessibilityRole="button" />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.kav, room]} pointerEvents="box-none">
        <Animated.View
          entering={SlideInDown.springify().damping(20)}
          exiting={SlideOutDown.duration(220)}
          style={[styles.sheet, sheetSize, full ? [styles.sheetFull, { paddingTop: insets.top + 8, paddingHorizontal: phone ? 14 : 40 }] : phone ? { paddingTop: insets.top + 8 } : styles.sheetWide, { backgroundColor: c.paper, borderColor: c.edge, paddingBottom: Math.max(insets.bottom, 8) }]}
        >
          <View style={styles.top}>
            {full && !phone && !shut ? <View style={{ flex: 1 }}>{title}</View> : (<>
            {phone ? done : null}
            {phone || full ? null : shut ? bin : actions}
            </>)}
            {phone ? <View style={{ flex: 1 }} /> : null}
            {full && !shut ? <SaveButton what="note" id={id} named={!phone} /> : null}
            {shut ? null : <ExportButton what="note" id={id} label="Export note" named={!phone} />}
            {phone && shut ? bin : null}
            {phone && !full && !shut ? (<>
              <Bouncy onPress={() => setRemind(!remind)} accessibilityRole="button" accessibilityLabel={note.reminder ? `Reminder ${formatDue(note.reminder)}` : 'Remind me'} aria-expanded={remind}
                style={[styles.icon, { borderColor: c.edge, backgroundColor: note.reminder ? c.lime : remind ? c.tab : c.card }]}>
                <Bell size={18} color={note.reminder ? c.onLime : remind ? c.onTab : c.ink} />
              </Bouncy>
              <Bouncy onPress={() => setMore(!more)} accessibilityRole="button" accessibilityLabel={more ? 'Hide note actions' : `Folder, ${canPhoto && !note.locked ? 'photo, ' : ''}pin, ${canLock() ? 'lock ' : ''}or delete`} aria-expanded={more}
                style={[styles.icon, { borderColor: c.edge, backgroundColor: more ? c.tab : c.card }]}>
                <Dots size={18} color={more ? c.onTab : c.ink} />
              </Bouncy>
            </>) : null}
            {phone || shut ? null : expand}
            {shut && !phone ? <View style={{ flex: 1 }} /> : null}
            {phone ? null : done}
            {/* phones: the top right corner, always the logo's green */}
            {phone && !shut ? expand : null}
          </View>

          {phone && more && !full && !shut ? <View style={styles.top}>{actions}</View> : null}
          {shut || (full && !phone) ? null : form ? <><Text style={[styles.titleLabel, { color: c.muted }]}>Title</Text>{title}</> : title}
          {/* a plain note on a phone keeps the room for writing: these wait behind the dots */}
          {shut || full || (phone && !form && !more) ? null : <NoteMeta note={note} />}
          {note.locked && !shut && !full ? (
            <View style={[styles.open, { borderColor: c.edge, backgroundColor: c.lime }]}>
              <Text style={[styles.smallText, { color: c.onLime, flex: 1 }]}>Unlocked for now</Text>
              <Bouncy onPress={() => { void lockNow().then(close); }} accessibilityRole="button" style={[styles.small, styles.lockNow, { borderColor: c.edge, backgroundColor: c.card }]}>
                <Lock size={16} color={c.ink} /><Text style={[styles.smallText, { color: c.ink }]}>Lock now</Text>
              </Bouncy>
            </View>
          ) : null}
          {social && !shut && !full ? (
            <View style={[styles.calcHead, { marginBottom: 8, flexWrap: 'wrap', gap: 8 }]}>
              <Text style={[type.small, { color: c.muted }]}>{text.body.length} characters</Text>
              <Bouncy accessibilityRole="button" onPress={async () => {
                if (!text.body.trim()) { showToast({ message: 'Write a caption first' }); return; }
                try {
                  const copied = await Clipboard.setStringAsync(text.body);
                  showToast({ message: copied ? 'Caption copied' : 'Could not copy caption' });
                } catch { showToast({ message: 'Could not copy caption' }); }
              }} style={[styles.small, { borderColor: c.edge, backgroundColor: c.lime }]}>
                <Text style={[styles.smallText, { color: c.onLime }]}>Copy caption</Text>
              </Bouncy>
            </View>
          ) : null}
          <AddingPhotos note={id} />
          {text.calc && !full ? (
            <View style={[styles.calc, { borderColor: c.edge, backgroundColor: c.bg }]}>
              <View style={styles.calcHead}>
                <Text style={[type.label, { color: c.muted }]}>Saved from Calc</Text>
                <Bouncy hitSlop={12} onPress={async () => { await Clipboard.setStringAsync(tapeToText(text.calc!)); showToast({ message: 'Calculation copied' }); }}
                  accessibilityRole="button" accessibilityLabel="Copy calculation">
                  <Text style={[type.label, { color: c.violet }]}>Copy</Text>
                </Bouncy>
              </View>
              {/* a long tape scrolls inside its own box, so it never pushes the writing area off the screen */}
              <ScrollView style={{ maxHeight: phone ? 88 : 154 }} nestedScrollEnabled>
                {text.calc.map((l, i) => (
                  <Text key={i} style={[styles.calcLine, { color: c.ink }]} selectable>{l.expr} = <Text style={{ fontFamily: font.monoBold }}>{l.result}</Text></Text>
                ))}
              </ScrollView>
            </View>
          ) : null}
          {shut ? <LockedPanel id={id} title={note.title} /> : form ? (
            <NoteFormBody form={form} photos={<PhotoRow note={id} photos={note.photos} />} phone={phone} beside={full && width >= 860}
              onChange={(f) => { const patch = { ...withText(f), format: null }; if (note.locked) edit(id, patch); else update(id, patch); }} />
          ) : <NoteBody
            ref={bodyRef}
            id={id}
            photos={note.photos}
            body={text.body}
            format={text.format}
            onChange={(patch) => (note.locked ? edit(id, patch) : update(id, patch))}
            placeholder={text.calc ? 'Write a note under it…' : social ? 'Write your caption…' : 'Write anything…'}
            phone={phone}
          />}

          {shut || full || (phone && !remind) ? null : <View style={[styles.reminders, { borderColor: c.rule }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips} accessibilityLabel="Reminder">
              {note.reminder ? (
                <Bouncy onPress={() => setReminder(id, null)} accessibilityRole="button" accessibilityLabel={`Reminder ${formatDue(note.reminder)}. Clear it`}
                  style={[styles.chip, { borderColor: c.edge, backgroundColor: c.lime }]}>
                  <Bell size={15} color={c.onLime} />
                  <Text style={[styles.smallText, { color: c.onLime }]}>{formatDue(note.reminder)}  ✕</Text>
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
          </View>}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = themed({
  kav: { position: 'absolute', left: 0, right: 0, justifyContent: 'flex-end' },
  sheet: { width: '100%', alignSelf: 'center', paddingHorizontal: 18 },
  sheetWide: { maxWidth: 640, borderWidth: stroke, borderBottomWidth: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 24, paddingTop: 18 },
  sheetFull: { maxWidth: 860 }, // wide screens: a page, not a banner
  fullBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 'auto' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  small: { minHeight: 44, paddingHorizontal: 16, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  smallText: { fontFamily: font.bold, fontSize: 14 },
  third: { flex: 1, height: 48, borderRadius: radius.pill, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  open: { flexDirection: 'row', alignItems: 'center', borderWidth: stroke, borderRadius: radius.md, paddingLeft: 14, paddingRight: 5, paddingVertical: 5, marginBottom: 8 },
  lockNow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  icon: { width: 44, height: 44, borderRadius: 22, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  title: { paddingVertical: 8, fontSize: 28, lineHeight: 34 },
  titleLabel: { fontFamily: font.bold, fontSize: 13, lineHeight: 18 },
  titleBox: { height: 50, borderWidth: stroke, borderRadius: 13, paddingHorizontal: 11, paddingVertical: 0, fontSize: 22, lineHeight: 28, marginTop: 4, marginBottom: 8 },
  calc: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginTop: 4, marginBottom: 8 },
  calcHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  calcLine: { fontFamily: font.mono, fontSize: 14, lineHeight: 22 },
  reminders: { borderTopWidth: 1.5, marginHorizontal: -18, paddingTop: 8 },
  chips: { gap: 8, paddingHorizontal: 18, alignItems: 'center' },
  chip: { minHeight: 44, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 6 },
  bell: { flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 4 },
});

/** Rendered once at the app root so the sheet and its scrim cover the tab bar. */
export function NoteEditorHost() {
  const id = useNotes((s) => s.editingId);
  // get the text editor ready once the first screen has settled
  useEffect(() => { const t = setTimeout(preloadNoteBody, 2500); return () => clearTimeout(t); }, []);
  return id ? <NoteEditor key={id} id={id} /> : null;
}
