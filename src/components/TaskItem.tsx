import { memo, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type HostInstance } from "react-native";
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, { FadeInDown, FadeOutLeft, LinearTransition, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Bouncy } from './Bouncy';
import { AddToGoogle } from './AddToGoogle';
import { EmailMe } from './EmailMe';
import { openDue } from './DueEditor';
import { eased, plainHover } from './hover';
import { LinkedWords, OpenLinks } from './Links';
import { Chevron, Clock, Flag, Pencil, Trash } from './Icons';
import { isLedger } from '../theme/look';
import { useTheme } from '../theme/useTheme';
import { font, motion, palette, radius, stroke, type } from '../theme/tokens';
import { themed } from '../theme/styles';
import { formatDue } from '../lib/parseTask';
import { linksIn } from '../lib/links';
import type { Task } from '../store/tasks';

const SWIPE_DELETE = -110;

type Props = {
  task: Task;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onPriority: (id: string) => void;
  tourRef?: (n: HostInstance | null) => void;
  now: number;
  /** select mode: tapping picks the task for Move or Delete instead of checking it off */
  selecting?: boolean;
  selected?: boolean;
  onSelect?: (id: string) => void;
  /** wide screens: tapping opens the task in the details pane */
  onOpen?: (id: string) => void;
  active?: boolean;
  /** phones: the row keeps its width for the title, and tapping it edits the words, with priority, move and delete underneath */
  compact?: boolean;
  expanded?: boolean;
  onExpand?: (id: string | null) => void;
  onMove?: (id: string) => void;
  /** full screen: tapping the words edits them */
  tapEdits?: boolean;
};

/** Ledger writes a tag as a word: "Work". */
const tagWord = (tag: string) => tag[0].toUpperCase() + tag.slice(1);

function Check({ done }: { done: boolean }) {
  const c = useTheme();
  const s = useSharedValue(done ? 1 : 0);
  const calm = useReducedMotion();
  const burst = useSharedValue(1);
  const was = useRef(done);
  useEffect(() => {
    s.value = withSpring(done ? 1 : 0, motion.spring);
    // finishing one sends a ring out from the box
    if (done && !was.current && !calm) { burst.value = 0; burst.value = withTiming(1, { duration: 480 }); }
    was.current = done;
  }, [done, s, burst, calm]);
  const ring = useAnimatedStyle(() => ({ opacity: 1 - burst.value, transform: [{ scale: 1 + burst.value * 1.1 }] }));
  const fill = useAnimatedStyle(() => ({ opacity: s.value, transform: [{ scale: interpolate(s.value, [0, 1], [0.4, 1]) }] }));
  return (
    <View>
    <Animated.View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, styles.burst, isLedger() && { borderRadius: 13 }, { borderColor: c.coral }, ring]} />
    <View style={[styles.check, { borderColor: c.edge }, isLedger() && [styles.checkRound, { borderColor: done ? c.coral : c.ink }]]}>
      <Animated.View style={[StyleSheet.absoluteFill, fill]} aria-hidden>
        <LinearGradient colors={c.eq} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.checkFill}>
          <Text style={[styles.tick, { color: c.onEq }]}>✓</Text>
        </LinearGradient>
      </Animated.View>
    </View>
    </View>
  );
}

function Pick({ on }: { on: boolean }) {
  const c = useTheme();
  return (
    <View style={[styles.check, { borderRadius: 13, borderColor: c.edge, backgroundColor: on ? c.violet : c.card, alignItems: 'center', justifyContent: 'center' }]}>
      {on ? <Text style={[styles.tick, { color: c.onViolet }]}>✓</Text> : null}
    </View>
  );
}

export const TaskItem = memo(function TaskItem({ task, onToggle, onDelete, onRename, onPriority, tourRef, now, selecting = false, selected = false, onSelect, onOpen, active = false, compact = false, expanded = false, onExpand, onMove, tapEdits }: Props) {
  const c = useTheme();
  const [renaming, setRenaming] = useState(false);
  const open = compact && expanded && !selecting;
  const editing = renaming || open;
  const [draft, setDraft] = useState(task.title);
  const [over, setOver] = useState(false); // the mouse is on the row
  const x = useSharedValue(0);

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .enabled(!editing && !selecting)
    .onUpdate((e) => { x.value = Math.min(0, e.translationX); })
    .onEnd((e) => {
      if (x.value < SWIPE_DELETE || e.velocityX < -900) {
        x.value = withTiming(-600, { duration: 180 }, (f) => { if (f) scheduleOnRN(onDelete, task.id); });
      } else {
        x.value = withSpring(0, motion.spring);
      }
    });

  const row = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const under = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, SWIPE_DELETE], [0, 1], 'clamp') }));

  const plain = isLedger(); // lines on the page, without boxes
  const priColor = plain ? (task.priority === 'high' ? c.coral : task.priority === 'low' ? c.edge : c.gradient[0]) : task.priority === 'high' ? palette.coral : task.priority === 'low' ? palette.lime : palette.pink;
  const meta = [task.due ? `${plain ? '' : '⏰ '}${formatDue(task.due)}` : null, task.tag ? (plain ? tagWord(task.tag) : `#${task.tag}`) : null].filter(Boolean).join('  ·  ');
  const overdue = !task.done && task.due !== null && task.due < now;

  const setEditing = (on: boolean) => {
    if (on) setDraft(task.title);
    if (compact) onExpand?.(on ? task.id : null); else setRenaming(on);
  };
  // a computer: double-click the words to edit them (one click may open the details pane)
  const lastPress = useRef(0);
  const press = () => {
    const at = Date.now();
    if (compact || tapEdits || at - lastPress.current < 400) { lastPress.current = 0; setEditing(true); return; }
    lastPress.current = at;
    onOpen?.(task.id);
  };
  const hasLink = linksIn(task.title).length > 0;
  const cancelled = useRef(false); // Escape: closing the field also blurs it, which must not save
  const save = () => {
    if (cancelled.current) { cancelled.current = false; return; }
    if (draft.trim() && draft.trim() !== task.title) onRename(task.id, draft); else setDraft(task.title);
  };
  const cancel = () => { cancelled.current = true; setDraft(task.title); setEditing(false); setTimeout(() => { cancelled.current = false; }, 50); };

  // the day and time are a button of their own, except on phones, where a tap anywhere opens the task with one inside
  const dueKey = (label: string) => (
    <Bouncy accessibilityRole="button" accessibilityLabel={task.due ? `Due ${formatDue(task.due)}. Change the day and time` : 'Add a day and time'} onPress={() => openDue(task.id)} hitSlop={6} style={styles.due}>
      <Text style={[type.label, styles.dueText, { color: overdue ? c.danger : c.muted }]}>{label}</Text>
    </Bouncy>
  );
  const dueLine = (
    <View style={styles.meta}>
      {plain && (task.due || editing) ? <Clock size={15} color={overdue ? c.danger : c.violet} /> : null}
      {task.due ? dueKey(`${overdue ? 'Overdue · ' : ''}${plain ? '' : '⏰ '}${formatDue(task.due)}`) : editing ? dueKey(plain ? 'Add a day and time' : '⏰ Add a day and time') : null}
      {task.tag ? <Text style={[type.label, { color: overdue ? c.danger : c.muted, textTransform: 'none' }]}>{task.due ? '·  ' : ''}{plain ? tagWord(task.tag) : `#${task.tag}`}</Text> : null}
    </View>
  );
  const ownDue = !compact && !selecting && !task.done;
  const metaText = meta ? <Text style={[type.label, { color: overdue ? c.danger : c.muted, textTransform: 'none', marginTop: 3, flexShrink: 1 }]}>{overdue ? 'Overdue · ' : ''}{meta}</Text> : null;
  const metaLine = metaText && plain && task.due ? <View style={styles.metaPlain}><View style={{ marginTop: 3 }}><Clock size={15} color={overdue ? c.danger : c.violet} /></View>{metaText}</View> : metaText;
  const tool = [styles.tool, { borderColor: c.edge, backgroundColor: c.card }, plain && styles.toolPlain];

  return (
    <Animated.View ref={tourRef} entering={FadeInDown.springify().damping(18)} exiting={FadeOutLeft.duration(200)} layout={LinearTransition.springify().damping(20)} style={[styles.outer, plain && styles.outerPlain]}>
      <Animated.View style={[styles.under, { backgroundColor: c.danger }, under]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <Text style={styles.underText}>Delete</Text>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          onPointerEnter={(e) => { if (e.nativeEvent.pointerType === 'mouse') setOver(true); }}
          onPointerLeave={() => setOver(false)}
          style={[eased, styles.row, { backgroundColor: over && !editing ? plainHover(c) : active || selected ? c.cardAlt : c.card, borderColor: active || (over && !editing) ? c.violet : c.edge, opacity: task.done && !selecting && !plain ? 0.6 : 1 },
            plain && [styles.rowPlain, { borderColor: c.rule }, over || active || selected ? null : { backgroundColor: c.paper }], row]}>
          {plain ? <View aria-hidden style={[styles.bar, { backgroundColor: task.done ? 'transparent' : priColor }]} /> : null}
          {selecting ? (
            <Bouncy accessibilityRole="checkbox" aria-checked={selected} accessibilityLabel={`Select ${task.title}`} onPress={() => onSelect?.(task.id)} hitSlop={10} scaleTo={0.85}>
              <Pick on={selected} />
            </Bouncy>
          ) : (
          <Bouncy
            accessibilityRole="checkbox"
            aria-checked={task.done}
            accessibilityLabel={task.title}
            accessibilityHint={task.done ? 'Marks the task as not done' : 'Marks the task as done'}
            onPress={() => onToggle(task.id)}
            hitSlop={10}
            scaleTo={0.85}
          >
            <Check done={task.done} />
          </Bouncy>
          )}

          {editing ? (
            // not a button while it's open: it holds a text field and buttons of its own
            <View style={styles.body}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onBlur={() => { save(); if (!compact) setEditing(false); }}
                onSubmitEditing={() => { save(); setEditing(false); }}
                onKeyPress={(e) => { if (e.nativeEvent.key === 'Escape') cancel(); }}
                autoFocus
                onFocus={(e) => {
                  // the web puts the cursor in front of the words; writing carries on after them
                  if (Platform.OS === 'web') { const el = e.target as unknown as HTMLInputElement; el.setSelectionRange(el.value.length, el.value.length); }
                }}
                returnKeyType="done"
                accessibilityLabel="Task name"
                style={[type.entry, styles.input, { color: c.ink, borderColor: c.violet }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]}
              />
              <OpenLinks text={draft} />
              {/* pressing it must not take the cursor out of the words first, or the row would close */}
              {ownDue ? <View {...(Platform.OS === 'web' ? ({ onMouseDown: (e: { preventDefault(): void }) => e.preventDefault() } as object) : {})}>{dueLine}</View> : metaLine}
              {open ? (
                <View style={styles.options}>
                  {task.done ? null : (
                    <Bouncy accessibilityRole="button" onPress={() => openDue(task.id)} style={[styles.option, { borderColor: c.edge, backgroundColor: c.lime }]}>
                      <Text style={[styles.optionText, { color: c.onLime }]}>Day & time</Text>
                    </Bouncy>
                  )}
                  <Bouncy accessibilityRole="button" accessibilityLabel={`Priority ${task.priority}. Change priority`} onPress={() => onPriority(task.id)} style={[styles.option, { borderColor: c.edge, backgroundColor: c.card }]}>
                    <View style={[styles.pri, { backgroundColor: priColor, borderColor: c.edge }]} />
                    <Text style={[styles.optionText, { color: c.ink }]}>{task.priority[0].toUpperCase() + task.priority.slice(1)}</Text>
                  </Bouncy>
                  <Bouncy accessibilityRole="button" accessibilityLabel={`Move ${task.title} to another list`} onPress={() => onMove?.(task.id)} style={[styles.option, { borderColor: c.edge, backgroundColor: c.card }]}>
                    <Text style={[styles.optionText, { color: c.ink }]}>Move</Text>
                  </Bouncy>
                  <Bouncy accessibilityRole="button" accessibilityLabel={`Delete ${task.title}`} onPress={() => onDelete(task.id)} style={[styles.option, { borderColor: c.edge, backgroundColor: c.card }]}>
                    <Text style={[styles.optionText, { color: c.danger }]}>Delete</Text>
                  </Bouncy>
                  {task.due && !task.done ? <EmailMe taskId={task.id} /> : null}
                  {task.due && !task.done ? <AddToGoogle id={task.id} title={task.title} due={task.due} /> : null}
                </View>
              ) : null}
            </View>
          ) : (
            <View style={[styles.body, compact && styles.bodyTall]}>
            <Pressable
              style={[styles.words, compact && styles.wordsTall]}
              onPress={selecting ? () => onSelect?.(task.id) : press}
              onLongPress={selecting ? undefined : () => setEditing(true)}
              // a button hides what's inside it from screen readers, so words with a link in them aren't one
              accessibilityRole={hasLink ? undefined : 'button'}
              accessibilityLabel={hasLink ? undefined : `${task.title}${meta ? ", " + meta : ""}`}
              aria-expanded={compact && !selecting ? false : undefined}
              accessibilityHint={selecting ? 'Selects the task' : compact ? 'Edits the words and shows priority, move and delete' : 'Double-click or long press to edit the words'}
              accessibilityActions={[{ name: 'longpress', label: 'Edit' }, { name: 'delete', label: 'Delete' }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === 'delete') onDelete(task.id);
                else setEditing(true);
              }}
            >
              <Text style={[type.entry, { color: plain && task.done ? c.muted : c.ink, textDecorationLine: task.done ? 'line-through' : 'none' }]} numberOfLines={3}>
                {selecting ? task.title : <LinkedWords>{task.title}</LinkedWords>}
              </Text>
              {ownDue ? null : metaLine}
            </Pressable>
            {ownDue ? dueLine : null}
            </View>
          )}

          {selecting ? null : open ? (
            <Bouncy accessibilityRole="button" accessibilityLabel={`Close options for ${task.title}`} onPress={() => { save(); setEditing(false); }} hitSlop={8} style={styles.closeHit}>
              <View style={{ transform: [{ rotate: '-90deg' }] }}><Chevron size={18} color={c.ink} /></View>
            </Bouncy>
          ) : (<>
          <Bouncy
            accessibilityRole="button"
            accessibilityLabel={`Priority ${task.priority}. Change priority`}
            onPress={() => onPriority(task.id)}
            hitSlop={8}
            style={styles.priHit}
          >
            {plain ? <Flag size={18} color={task.priority === 'high' ? c.coral : c.muted} filled={task.priority === 'high'} faint={task.priority === 'low'} /> : <View style={[styles.pri, { backgroundColor: priColor, borderColor: c.edge }]} />}
          </Bouncy>

          {/* on a phone a tap on the words edits, but a task that's mostly a link has few words left to tap */}
          {compact && !hasLink ? null : (
          <Bouncy
            accessibilityRole="button"
            accessibilityLabel={`Edit ${task.title}`}
            onPress={() => setEditing(true)}
            hitSlop={8}
            style={tool}
          >
            <Pencil size={plain ? 18 : 13} color={plain ? c.muted : c.ink} />
          </Bouncy>
          )}
          {compact ? null : (<>
          <Bouncy
            accessibilityRole="button"
            accessibilityLabel={`Delete ${task.title}`}
            onPress={() => onDelete(task.id)}
            hitSlop={8}
            style={tool}
          >
            <Trash size={plain ? 18 : 13} color={plain ? c.muted : c.danger} />
          </Bouncy>
          </>)}
          </>)}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
});

const styles = themed({
  outer: { marginBottom: 10, overflow: 'hidden', borderRadius: radius.md + 2 },
  under: { ...StyleSheet.absoluteFill, borderRadius: radius.md + 2, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 20 },
  underText: { color: '#fff', fontFamily: font.bold, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: stroke, borderRadius: radius.md + 2, paddingVertical: 12, paddingLeft: 12, paddingRight: 10, minHeight: 60 },
  // Ledger: ruled lines. The row covers the page's shading, so it starts right of the margin
  outerPlain: { marginBottom: 0, borderRadius: 0, marginLeft: 12 },
  rowPlain: { borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, minHeight: 68, paddingLeft: 10, paddingRight: 4, gap: 10 },
  bar: { position: 'absolute', left: 0, width: 3, height: 28, borderRadius: 2 },
  checkRound: { width: 26, height: 26, borderRadius: 13 },
  metaPlain: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  toolPlain: { width: 34, height: 44, borderWidth: 0, backgroundColor: 'transparent' },
  check: { width: 26, height: 26, borderRadius: 8, borderWidth: stroke, overflow: 'hidden' },
  burst: { borderWidth: 3, borderRadius: 8 },
  checkFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 15, fontFamily: font.black, lineHeight: 18 },
  body: { flex: 1, minHeight: 36, justifyContent: 'center' },
  // 16 px: anything smaller makes iPhones zoom in on the field
  input: { borderBottomWidth: 2, paddingVertical: 4 },
  closeHit: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  // the buttons also use the space under the close arrow
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, marginRight: -36 },
  words: { flexGrow: 1, justifyContent: 'center' },
  // the whole height of the card opens it, not just the words
  bodyTall: { alignSelf: 'stretch', marginVertical: -12 },
  wordsTall: { paddingVertical: 12 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  due: { marginLeft: -6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, backgroundColor: 'transparent' },
  dueText: { textTransform: 'none', textDecorationLine: 'underline' },
  option: { minHeight: 40, paddingHorizontal: 12, borderWidth: stroke, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 6 },
  optionText: { fontFamily: font.bold, fontSize: 13 },
  priHit: { width: 28, height: 44, alignItems: 'center', justifyContent: 'center' },
  tool: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  pri: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
});
