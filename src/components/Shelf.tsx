import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { Bouncy } from './Bouncy';
import { CalendarIcon, Close, Folder, ListCheck, Page, Plus, Trash } from './Icons';
import { pickNewNote } from './newNotePick';
import { ShelfDocs } from './ShelfDocs';
import { startOfDay } from '../lib/calendar';
import { useNow } from '../lib/useNow';
import { useEscape } from '../lib/useEscape';
import { useVisibleArea } from '../lib/useVisibleArea';
import { useTheme } from '../theme/useTheme';
import { font, listSwatch, radius, line, stroke, type } from '../theme/tokens';
import { liftRoom, themed } from '../theme/styles';
import { isLedger } from '../theme/look';
import { useNotes } from '../store/notes';
import { useLists, selectCurrent, type TaskList } from '../store/lists';
import { dropTarget, useDrag } from './drag';
import { useTasks } from '../store/tasks';
import { useUI, type ShelfLook } from '../store/ui';
import { play } from '../lib/sounds';
import {
  activeLists, canAddActive, drawers, fullMessage, LIST_COLORS, LIST_KINDS, listCounts, MAX_ACTIVE, savedLists,
  type ListColor, type ListKind,
} from '../lib/lists';

/*
 * The shelf: every list, active and saved, in one of three looks (a plain list, a bookshelf, a file cabinet).
 * Phones open it as a sheet from the list title; tablets and desktops keep it on the left.
 * Also here: the sheets for making or editing a list and for moving tasks to another list.
 */

// ---- Small shared pieces ------------------------------------------------------------------------------------------

const toast = (message: string, action?: { label: string; run: () => void }) => useUI.getState().showToast({ message, action });
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const SUGGEST: Record<ListKind, string> = { personal: 'Groceries', work: 'Client follow-ups', school: 'Homework' };
const KIND_NAME: Record<ListKind | 'saved', string> = { personal: 'Personal', work: 'Work', school: 'School', saved: 'Saved' };

export function ListDot({ color, size = 12 }: { color: string; size?: number }) {
  const c = useTheme();
  return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: c.edge, backgroundColor: listSwatch(color, c.mode).fill }} />;
}

function MiniBar({ done, total, color }: { done: number; total: number; color: string }) {
  const c = useTheme();
  return (
    <View style={isLedger() ? [styles.hair, { backgroundColor: c.edge }] : [styles.miniBar, { borderColor: c.edge, backgroundColor: c.card }]}>
      <View style={{ width: `${total ? Math.round((done / total) * 100) : 0}%`, height: '100%', backgroundColor: isLedger() ? c.violet : listSwatch(color, c.mode).fill }} />
    </View>
  );
}

const label = (l: TaskList) => (l.emoji ? `${l.emoji} ${l.name}` : l.name);

/** The new-list form, or why there's no room for another. */
export const newList = () => { if (canAddActive(useLists.getState().lists)) useListSheets.getState().openEditor(); else toast(fullMessage()); };
/** A list picked on the home page opens the task book. */
const leaveHome = () => { if (useUI.getState().home) useUI.getState().setTab('tasks'); };

/** Pick a list: open it and close the phone sheet. */
function useShelfActions(onPicked?: () => void) {
  const { select, restore, duplicate, remove, undoRemove } = useLists.getState();
  return {
    open: (id: string) => { select(id); useUI.getState().closeCalendar(); onPicked?.(); },
    takeOut: (id: string) => { const r = restore(id); if (!r.ok) toast(r.reason); else { useUI.getState().closeCalendar(); onPicked?.(); } },
    useAgain: (id: string) => { const r = duplicate(id, true); if (!r.ok) toast(r.reason); else { toast('Fresh copy made, all unchecked.'); useUI.getState().closeCalendar(); onPicked?.(); } },
    remove: (id: string) => { const r = remove(id); if (!r.ok) toast(r.reason); else { play('remove'); toast('List deleted', { label: 'Undo', run: undoRemove }); } },
    add: newList,
  };
}

// ---- The shelf ---------------------------------------------------------------------------------------------------

export function ShelfBody({ onPicked }: { onPicked?: () => void }) {
  const c = useTheme();
  const lists = useLists((s) => s.lists);
  const current = useLists(selectCurrent);
  const tasks = useTasks((s) => s.tasks);
  const look = useUI((s) => s.shelfLook);
  const setLook = useUI((s) => s.setShelfLook);
  const counts = useMemo(() => listCounts(tasks), [tasks]);
  const [picked, setPicked] = useState<string | null>(null);
  const act = useShelfActions(onPicked);
  const active = activeLists(lists);
  const saved = savedLists(lists);
  const pickedList = saved.find((l) => l.id === picked) ?? null;
  const shown: ShelfLook = look === 'books' || look === 'cabinet' ? look : 'list';
  // a list just saved: show it in Saved for a moment, so the save is visible
  const flash = useUI((s) => s.shelfFlash);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => useUI.getState().flashShelf(null), 2500);
    return () => clearTimeout(t);
  }, [flash]);
  const over = useDrag((s) => s.overList);
  const props = { active, saved, counts, currentId: current?.id, act, picked, setPicked, flash, over };

  const looks = (
      <View style={styles.looks} accessibilityRole="radiogroup" accessibilityLabel="Shelf look">
        {(['list', 'books', 'cabinet'] as const).map((k) => {
          const on = shown === k;
          return (
            <Bouncy key={k} accessibilityRole="radio" aria-checked={on} onPress={() => setLook(k)} accessibilityLabel={k === 'list' ? 'List' : k === 'books' ? 'Bookshelf' : 'Cabinet'}
              style={[styles.look, { borderColor: c.edge, backgroundColor: on ? c.tab : c.card }]}>
              <Text style={[styles.lookText, { color: on ? c.onTab : c.ink }]}>{k === 'list' ? 'List' : k === 'books' ? 'Bookshelf' : 'Cabinet'}</Text>
            </Bouncy>
          );
        })}
      </View>
  );
  const plain = isLedger();
  return (
    <View>
      {plain ? <QuickAdds onPicked={onPicked} /> : looks}
      <Text style={[type.label, styles.section, { color: c.muted }]}>{plain ? 'Lists' : 'Active'} · {MAX_ACTIVE == null ? active.length : active.length > MAX_ACTIVE ? `${active.length} · over the limit of ${MAX_ACTIVE}` : `${active.length} of ${MAX_ACTIVE}`}</Text>
      {shown === 'list' ? <ListLook {...props} /> : shown === 'books' ? <BookLook {...props} /> : <CabinetLook {...props} />}
      {pickedList && shown !== 'list' ? <SavedActions list={pickedList} act={act} onDone={() => setPicked(null)} /> : null}
      <ShelfDocs onOpen={() => useUI.getState().setShelfOpen(false)} />
      {plain ? <View style={styles.looksLast}>{looks}</View> : null}
    </View>
  );
}

/** Ledger: the things people start most, at the top of the shelf. */
function QuickAdds({ onPicked }: { onPicked?: () => void }) {
  const c = useTheme();
  const ui = useUI.getState();
  const now = useNow();
  const adds: [string, typeof Page, () => void][] = [
    ['New task', ListCheck, () => { onPicked?.(); ui.newTask(); }],
    ['New note', Page, () => { useNotes.getState().create(); }],
    ['New doc', Folder, () => pickNewNote(null, true)],
    ['Add to calendar', CalendarIcon, () => { onPicked?.(); ui.openCalendar('month', now, startOfDay(now)); }],
  ];
  return (
    <View style={styles.adds}>
      {adds.map(([name, Icon, run]) => (
        <Bouncy key={name} accessibilityRole="button" onPress={() => { ui.setShelfOpen(false); run(); }} style={[styles.addTile, { borderColor: c.edge, backgroundColor: c.card }]}>
          <Icon size={22} color={c.violet} />
          <Text style={[styles.addText, { color: c.ink }]} numberOfLines={2}>{name}</Text>
        </Bouncy>
      ))}
    </View>
  );
}

type LookProps = {
  active: TaskList[]; saved: TaskList[]; counts: Record<string, { done: number; total: number }>; currentId?: string;
  act: ReturnType<typeof useShelfActions>; picked: string | null; setPicked: (id: string | null) => void;
  /** a list just saved to the shelf, shown lit up */
  flash: string | null;
  /** the list a dragged task is over (it moves there on drop) */
  over: string | null;
};

function ListLook({ active, saved, counts, currentId, act, flash, over }: LookProps) {
  const c = useTheme();
  const row = (l: TaskList, isSaved: boolean) => {
    const n = counts[l.id] ?? { done: 0, total: 0 };
    const on = l.id === currentId;
    return (
      <View key={l.id} ref={isSaved ? undefined : dropTarget(l.id)}>
        <Bouncy accessibilityRole="button" accessibilityLabel={`${l.name}, ${n.done} of ${n.total} done${isSaved ? ', saved' : ''}`}
          aria-selected={on} onPress={() => (isSaved ? act.takeOut(l.id) : act.open(l.id))} scaleTo={0.98}
          style={[styles.listRow, l.id === over
            ? { borderColor: c.lime, backgroundColor: c.card, borderStyle: 'dashed' }
            : l.id === flash
            ? { borderColor: c.violet, backgroundColor: c.card }
            : { borderColor: on ? c.edge : 'transparent', backgroundColor: on ? c.card : 'transparent', opacity: isSaved ? 0.8 : 1 }]}>
          <ListDot color={l.color} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.rowName, { color: c.ink }]} numberOfLines={1}>{label(l)}</Text>
            <MiniBar done={n.done} total={n.total} color={l.color} />
          </View>
          <Text style={[type.label, { color: c.muted }]}>{isLedger() ? `${n.done} of ${n.total}` : `${n.done}/${n.total}`}</Text>
        </Bouncy>
        {isSaved ? (
          <View style={styles.savedLinks}>
            <TextLink onPress={() => act.takeOut(l.id)}>Take out</TextLink>
            <TextLink onPress={() => act.useAgain(l.id)}>Use again</TextLink>
            <Bouncy accessibilityRole="button" accessibilityLabel={`Delete ${l.name}`} onPress={() => act.remove(l.id)} hitSlop={8}>
              <Trash size={14} color={c.danger} />
            </Bouncy>
          </View>
        ) : null}
      </View>
    );
  };
  return (
    <View>
      {active.map((l) => row(l, false))}
      {isLedger() ? (
        <Bouncy accessibilityRole="button" onPress={act.add} style={[styles.newRow, { borderColor: c.rule }]}>
          <Plus size={20} color={c.violet} /><Text style={[styles.rowName, { color: c.ink }]}>New list</Text>
        </Bouncy>
      ) : <TextLink onPress={act.add} style={styles.newList}>+ New list</TextLink>}
      {isLedger() && !saved.length ? null : (<>
      <Text style={[type.label, styles.section, { color: c.muted }]}>Saved · {saved.length}</Text>
      {saved.length ? saved.map((l) => row(l, true)) : <EmptySaved />}
      </>)}
    </View>
  );
}

function Spine({ l, counts, lifted, faded, onPress, over }: { l: TaskList; counts: LookProps['counts']; lifted: boolean; faded?: boolean; onPress: () => void; over?: boolean }) {
  const c = useTheme();
  const n = counts[l.id] ?? { done: 0, total: 0 };
  const h = 104 + Math.min(n.total, 10) * 3;
  const sw = listSwatch(faded ? 'taupe' : l.color, c.mode);
  return (
    <Bouncy ref={faded ? undefined : dropTarget(l.id)} accessibilityRole="button" accessibilityLabel={`${l.name}, ${n.done} of ${n.total} done`} aria-selected={lifted} onPress={onPress} scaleTo={0.96}
      style={[styles.spine, { height: h, backgroundColor: sw.fill, borderColor: over ? c.lime : c.edge, borderWidth: over ? 3 : line(), transform: [{ translateY: lifted || over ? -8 : 0 }] }]}>
      <View style={[styles.spineBand, { height: n.total ? Math.round((n.done / n.total) * 30) : 0 }]} />
      <View style={[styles.spineTextBox, { width: h - 14, transform: [{ rotate: '-90deg' }] }]}>
        <Text style={[styles.spineText, { color: sw.ink }]} numberOfLines={1}>{label(l)}</Text>
      </View>
    </Bouncy>
  );
}

function BookLook({ active, saved, counts, currentId, act, picked, setPicked, flash, over }: LookProps) {
  const c = useTheme();
  const plank = <View style={[styles.plank, { borderColor: c.edge }]} />;
  return (
    <View>
      <View style={styles.books}>
        {active.map((l) => <Spine key={l.id} l={l} counts={counts} lifted={l.id === currentId} over={l.id === over} onPress={() => act.open(l.id)} />)}
        <Bouncy accessibilityRole="button" accessibilityLabel="New list" onPress={act.add} style={[styles.spine, styles.addSpine, { borderColor: c.edge }]}>
          <Text style={[styles.plus, { color: c.ink }]}>+</Text>
        </Bouncy>
      </View>
      {plank}
      <Text style={[type.label, styles.section, { color: c.muted }]}>Saved · {saved.length}</Text>
      {saved.length ? (
        <>
          <View style={styles.books}>
            {saved.map((l) => <Spine key={l.id} l={l} counts={counts} faded lifted={l.id === picked || l.id === flash} onPress={() => setPicked(picked === l.id ? null : l.id)} />)}
          </View>
          {plank}
        </>
      ) : <EmptySaved />}
      <Text style={[styles.hint, { color: c.muted }]}>The raised spine is the open list. The dark band shows how much is done.</Text>
    </View>
  );
}

function CabinetLook({ active, saved, counts, currentId, act, picked, setPicked, flash, over }: LookProps) {
  const c = useTheme();
  const [savedOpen, setSavedOpen] = useState(false);
  // a list just saved opens the Saved drawer, and it stays open (derived during render, no extra pass)
  if (flash && !savedOpen && saved.some((l) => l.id === flash)) setSavedOpen(true);
  const groups = drawers([...active, ...saved]);
  return (
    <View>
      {groups.map((g) => {
        const isSaved = g.key === 'saved';
        const open = !isSaved || savedOpen;
        return (
          <View key={g.key} style={[styles.drawer, { borderColor: c.edge, backgroundColor: open ? c.card : c.cardAlt }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${KIND_NAME[g.key]} drawer, ${plural(g.lists.length, 'list')}`}
              aria-expanded={open} onPress={() => isSaved && setSavedOpen(!savedOpen)} style={styles.drawerHead}>
              <Text style={[type.label, { color: c.ink, flex: 1 }]}>{KIND_NAME[g.key]}</Text>
              <View style={[styles.handle, { borderColor: c.edge }]} />
              <Text style={[type.label, { color: c.muted, flex: 1, textAlign: 'right' }]}>{g.lists.length}</Text>
            </Pressable>
            {open ? (
              <View style={styles.files}>
                {g.lists.map((l) => {
                  const n = counts[l.id] ?? { done: 0, total: 0 };
                  const sw = listSwatch(isSaved ? 'taupe' : l.color, c.mode);
                  const on = isSaved ? l.id === picked || l.id === flash : l.id === currentId;
                  return (
                    <Bouncy key={l.id} ref={isSaved ? undefined : dropTarget(l.id)} accessibilityRole="button" accessibilityLabel={`${l.name}, ${n.done} of ${n.total} done`} aria-selected={on}
                      onPress={() => (isSaved ? setPicked(picked === l.id ? null : l.id) : act.open(l.id))}
                      style={[styles.file, { backgroundColor: sw.fill, borderColor: l.id === over ? c.lime : l.id === flash ? c.violet : c.edge, borderWidth: on || l.id === over ? 3 : line() }]}>
                      <Text style={[styles.fileText, { color: sw.ink }]} numberOfLines={1}>{label(l)} · {n.done}/{n.total}</Text>
                    </Bouncy>
                  );
                })}
                {!isSaved ? (
                  <Bouncy accessibilityRole="button" accessibilityLabel={`New ${KIND_NAME[g.key].toLowerCase()} list`}
                    onPress={() => { if (canAddActive(useLists.getState().lists)) useListSheets.getState().openEditor(undefined, g.key as ListKind); else act.add(); }}
                    style={[styles.file, styles.addFile, { borderColor: c.edge }]}>
                    <Text style={[styles.fileText, { color: c.ink }]}>+</Text>
                  </Bouncy>
                ) : g.lists.length ? null : <Text style={[styles.hint, { color: c.muted, marginTop: 0 }]}>Nothing saved yet.</Text>}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function SavedActions({ list, act, onDone }: { list: TaskList; act: LookProps['act']; onDone: () => void }) {
  const c = useTheme();
  return (
    <Animated.View entering={FadeIn.duration(150)} style={[styles.savedBar, { borderColor: c.edge, backgroundColor: c.card }]}>
      <Text style={[styles.rowName, { color: c.ink }]} numberOfLines={1}>{label(list)}</Text>
      <View style={styles.savedLinks}>
        <TextLink onPress={() => { onDone(); act.takeOut(list.id); }}>Take out</TextLink>
        <TextLink onPress={() => { onDone(); act.useAgain(list.id); }}>Use again</TextLink>
        <Bouncy accessibilityRole="button" accessibilityLabel={`Delete ${list.name}`} onPress={() => { onDone(); act.remove(list.id); }} hitSlop={8}>
          <Trash size={14} color={c.danger} />
        </Bouncy>
      </View>
    </Animated.View>
  );
}

function EmptySaved() {
  const c = useTheme();
  return <Text style={[styles.hint, { color: c.muted, marginTop: 0 }]}>Save a list from its ··· menu to keep it here, out of the way until you need it again.</Text>;
}

export function TextLink({ onPress, children, style, color }: { onPress: () => void; children: ReactNode; style?: object; color?: string }) {
  const c = useTheme();
  return (
    <Bouncy accessibilityRole="button" onPress={onPress} hitSlop={6} style={style}>
      <Text style={[styles.link, { color: color ?? c.violet }]}>{children}</Text>
    </Bouncy>
  );
}

// ---- Sheets: shelf (phones), make or edit a list, move tasks ----------------------------------------------------

type ListSheets = {
  editor: { id?: string; kind?: ListKind } | null;
  move: { ids: string[]; done?: () => void } | null;
  openEditor: (id?: string, kind?: ListKind) => void;
  openMove: (ids: string[], done?: () => void) => void;
  close: () => void;
};

export const useListSheets = create<ListSheets>()((set) => ({
  editor: null,
  move: null,
  openEditor: (id, kind) => set({ editor: { id, kind }, move: null }),
  openMove: (ids, done) => set({ move: { ids, done }, editor: null }),
  close: () => set({ editor: null, move: null }),
}));

type Frame = {
  onClose: () => void; title: string; children: ReactNode;
  /** room for two columns */
  wide?: boolean;
  /** as tall as the screen allows */
  tall?: boolean;
  /** stays in view under what scrolls */
  footer?: ReactNode;
  /** changes with each step inside, so a new step starts at its top */
  page?: string;
};

export function SheetFrame({ onClose, title, children, wide, tall, footer, page }: Frame) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  useEscape(onClose);
  const area = useVisibleArea(); // web: stay above the on-screen keyboard
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.kav, area && { flex: 0, position: 'absolute', left: 0, right: 0, top: area.top, height: area.height }]} pointerEvents="box-none">
        <Animated.View entering={SlideInDown.springify().damping(20)} exiting={SlideOutDown.duration(220)}
          style={[styles.sheet, wide && { maxWidth: 1180 }, { backgroundColor: c.bg, borderColor: c.edge, paddingBottom: Math.max(insets.bottom, 20) }]}>
          <View style={[styles.grabber, { backgroundColor: c.muted }]} />
          <View style={styles.sheetHead}>
            <Text style={[type.title, { color: c.ink, flex: 1 }]} accessibilityRole="header">{title}</Text>
            <Bouncy accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={[styles.close, { borderColor: c.edge, backgroundColor: c.card }]}>
              <Close size={16} color={c.ink} />
            </Bouncy>
          </View>
          <ScrollView key={page} style={[liftRoom.out, { maxHeight: tall ? undefined : 570, flexShrink: 1 }]} contentContainerStyle={liftRoom.in} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {footer}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

function ShelfSheet() {
  const close = () => useUI.getState().setShelfOpen(false);
  return <SheetFrame title="Your shelf" onClose={close}><ShelfBody onPicked={() => { close(); leaveHome(); }} /></SheetFrame>;
}

function ListEditor({ id, kind: startKind }: { id?: string; kind?: ListKind }) {
  const c = useTheme();
  const existing = useLists((s) => s.lists.find((l) => l.id === id));
  const [name, setName] = useState(existing?.name ?? '');
  const [color, setColor] = useState<ListColor>(existing?.color ?? 'coral');
  const [kind, setKind] = useState<ListKind>(existing?.kind ?? startKind ?? 'personal');
  const close = useListSheets((s) => s.close);
  const input = useRef<TextInputInstance>(null);
  const suggestion = SUGGEST[kind];
  // focus once the sheet has slid in: autoFocus loses out to the press that opened it on web, and the field can't take
  // focus while the slide-in still hides it, so keep trying for about a second
  useEffect(() => {
    let tries = 0;
    const t = setInterval(() => {
      input.current?.focus();
      if (input.current?.isFocused() || ++tries >= 8) clearInterval(t);
    }, 150);
    return () => clearInterval(t);
  }, []);
  const save = () => {
    if (existing) { useLists.getState().update(existing.id, { name, color, kind }); close(); return; }
    const r = useLists.getState().create({ name: name || 'New list', color, kind });
    if (!r.ok) toast(r.reason); else leaveHome();
    close();
    useUI.getState().setShelfOpen(false);
  };
  return (
    <SheetFrame title={existing ? 'Edit list' : 'New list'} onClose={close}>
      <Text style={[type.label, styles.section, { color: c.muted }]}>Name</Text>
      <TextInput ref={input} value={name} onChangeText={setName} onSubmitEditing={save} placeholder={suggestion} placeholderTextColor={c.muted}
        onKeyPress={(e) => {
          // Tab takes the suggested name when the field is empty
          if (e.nativeEvent.key === 'Tab' && !name.trim()) { e.preventDefault(); setName(suggestion); }
        }}
        maxLength={100} returnKeyType="done" accessibilityLabel="List name"
        style={[styles.field, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
      {Platform.OS === 'web' && !name.trim() ? (
        <Text style={[styles.hint, { color: c.muted, marginTop: 6 }]}>Press Tab to use “{suggestion}”.</Text>
      ) : null}
      <Text style={[type.label, styles.section, { color: c.muted }]}>Colour</Text>
      <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel="Colour">
        {LIST_COLORS.map((k) => (
          <Bouncy key={k} accessibilityRole="radio" accessibilityLabel={k} aria-checked={k === color} onPress={() => setColor(k)}
            style={[styles.swatch, { backgroundColor: listSwatch(k, c.mode).fill, borderColor: c.edge, borderWidth: k === color ? 4 : line() }]} />
        ))}
      </View>
      <Text style={[type.label, styles.section, { color: c.muted }]}>Kind (the cabinet drawer it goes in)</Text>
      <View style={styles.looks} accessibilityRole="radiogroup" accessibilityLabel="Kind">
        {LIST_KINDS.map((k) => (
          <Bouncy key={k} accessibilityRole="radio" aria-checked={k === kind} onPress={() => setKind(k)}
            style={[styles.look, { borderColor: c.edge, backgroundColor: k === kind ? c.tab : c.card }]}>
            <Text style={[styles.lookText, { color: k === kind ? c.onTab : c.ink }]}>{KIND_NAME[k]}</Text>
          </Bouncy>
        ))}
      </View>
      <Bouncy accessibilityRole="button" onPress={save} style={[styles.primary, { backgroundColor: c.coral, borderColor: c.edge }]}>
        <Text style={[styles.primaryText, { color: c.onCoral }]}>{existing ? 'Save' : 'Make list'}</Text>
      </Bouncy>
    </SheetFrame>
  );
}

function MoveSheet({ ids, done }: { ids: string[]; done?: () => void }) {
  const c = useTheme();
  const lists = useLists((s) => s.lists);
  const tasks = useTasks((s) => s.tasks);
  const close = useListSheets((s) => s.close);
  const from = new Set(tasks.filter((t) => ids.includes(t.id)).map((t) => t.listId));
  const targets = activeLists(lists).filter((l) => !(from.size === 1 && from.has(l.id)));
  const move = (to: TaskList) => {
    const before = new Map(useTasks.getState().tasks.filter((t) => ids.includes(t.id)).map((t) => [t.id, t.listId]));
    useTasks.getState().moveTo(ids, to.id);
    close();
    done?.();
    toast(`Moved ${plural(ids.length, 'task')} to ${to.name}`, {
      label: 'Undo',
      run: () => useTasks.setState((s) => ({
        tasks: s.tasks.map((t) => (before.has(t.id) ? { ...t, listId: before.get(t.id)!, changedAt: Date.now() } : t)),
      })),
    });
  };
  return (
    <SheetFrame title={`Move ${plural(ids.length, 'task')} to…`} onClose={close}>
      {targets.map((l) => (
        <Bouncy key={l.id} accessibilityRole="button" onPress={() => move(l)} scaleTo={0.98} style={[styles.listRow, { borderColor: c.edge, backgroundColor: c.card, marginBottom: 8 }]}>
          <ListDot color={l.color} />
          <Text style={[styles.rowName, { color: c.ink, flex: 1 }]} numberOfLines={1}>{label(l)}</Text>
        </Bouncy>
      ))}
      {targets.length ? null : <Text style={[styles.hint, { color: c.muted }]}>Make another list first.</Text>}
    </SheetFrame>
  );
}

/** Rendered once at the app root. */
export function ListSheetsHost() {
  const shelfOpen = useUI((s) => s.shelfOpen);
  const editor = useListSheets((s) => s.editor);
  const move = useListSheets((s) => s.move);
  if (editor) return <ListEditor key={editor.id ?? 'new'} id={editor.id} kind={editor.kind} />;
  if (move) return <MoveSheet ids={move.ids} done={move.done} />;
  return shelfOpen ? <ShelfSheet /> : null;
}

const styles = themed({
  adds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  addTile: { flexGrow: 1, flexBasis: '45%', minHeight: 86, gap: 8, justifyContent: 'space-between', borderWidth: stroke, borderRadius: radius.md, padding: 12 },
  addText: { fontFamily: font.bold, fontSize: 15, lineHeight: 19 },
  hair: { height: 3, borderRadius: 2, marginTop: 7, overflow: 'hidden' },
  newRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderTopWidth: 1, borderBottomWidth: 1, paddingHorizontal: 4, marginTop: 4 },
  looksLast: { marginTop: 18 },
  looks: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  look: { minHeight: 32, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: stroke, justifyContent: 'center' },
  lookText: { fontFamily: font.bold, fontSize: 12 },
  section: { marginTop: 16, marginBottom: 8, marginHorizontal: 2 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderWidth: stroke, borderRadius: 14 },
  rowName: { fontFamily: font.bold, fontSize: 14, marginBottom: 4 },
  miniBar: { height: 7, borderWidth: 1.5, borderRadius: 99, overflow: 'hidden' },
  savedLinks: { flexDirection: 'row', alignItems: 'center', gap: 14, marginLeft: 32, marginBottom: 8 },
  link: { fontFamily: font.bold, fontSize: 13 },
  newList: { paddingVertical: 8, paddingHorizontal: 10 },
  hint: { fontFamily: font.medium, fontSize: 12, lineHeight: 17, marginTop: 10, marginHorizontal: 2 },
  books: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', gap: 5, paddingHorizontal: 6, paddingTop: 10 },
  spine: { width: 34, borderWidth: stroke, borderTopLeftRadius: 5, borderTopRightRadius: 5, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  spineBand: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(17,17,17,0.28)' },
  spineTextBox: { position: 'absolute', height: 30, alignItems: 'center', justifyContent: 'center' },
  spineText: { fontFamily: font.black, fontSize: 13 },
  addSpine: { height: 96, borderStyle: 'dashed', backgroundColor: 'transparent' },
  plus: { fontFamily: font.black, fontSize: 20 },
  plank: { height: 10, backgroundColor: '#C9B89A', borderWidth: stroke, borderRadius: 3, marginTop: -2 },
  drawer: { borderWidth: stroke, borderRadius: 12, marginBottom: 8, overflow: 'hidden' },
  drawerHead: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 12 },
  handle: { width: 38, height: 9, borderWidth: stroke, borderRadius: 99 },
  files: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 10, paddingBottom: 10 },
  file: { borderTopLeftRadius: 9, borderTopRightRadius: 9, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, paddingHorizontal: 10, paddingVertical: 5, maxWidth: '100%' },
  fileText: { fontFamily: font.bold, fontSize: 12 },
  addFile: { borderWidth: stroke, borderStyle: 'dashed' },
  savedBar: { borderWidth: stroke, borderRadius: 14, padding: 10, paddingBottom: 2, marginTop: 12 },
  kav: { flex: 1, justifyContent: 'flex-end' },
  sheet: { flexShrink: 1, marginTop: 8, width: '100%', maxWidth: 520, alignSelf: 'center', borderWidth: stroke, borderBottomWidth: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingTop: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, opacity: 0.5, marginBottom: 10 },
  close: { width: 36, height: 36, borderRadius: 18, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  field: { height: 50, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 18, fontFamily: font.medium, fontSize: 16 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 36, height: 36, borderRadius: 18 },
  primary: { minHeight: 50, marginTop: 20, marginBottom: 6, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: font.bold, fontSize: 15 },
});
