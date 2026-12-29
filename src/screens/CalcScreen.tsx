import { useCallback, useEffect, useRef } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import Animated, { FadeInDown, FadeInUp, LinearTransition } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import { useShallow } from 'zustand/react/shallow';
import { Header } from '../components/Header';
import { Bouncy } from '../components/Bouncy';
import { useTourTarget } from '../components/tour';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { useCalc } from '../store/calc';
import { useNotes } from '../store/notes';
import { useRates } from '../store/rates';
import { saveTape, useCalcSheet } from '../components/CalcSheets';
import { CurrencyDisplay, ModeSwitch, useConversion } from '../components/Currency';
import { UnitDisplay, useUnitConversion } from '../components/Units';
import { useUI, selectLanding } from '../store/ui';
import { play } from '../lib/sounds';
import { layerOpen } from '../lib/useEscape';
import { displayValue, exprString, formatNumber, liveTotal, normalize, readNumber, type CalcAction, type Op } from '../lib/calc';

type Key = { label: string; action: CalcAction; kind?: 'op' | 'eq' | 'fn'; a11y?: string };

const keys: Key[] = [
  { label: 'AC', action: { type: 'clear' }, kind: 'fn', a11y: 'All clear' },
  { label: '±', action: { type: 'negate' }, kind: 'fn', a11y: 'Plus minus' },
  { label: '%', action: { type: 'percent' }, kind: 'fn', a11y: 'Percent' },
  { label: '÷', action: { type: 'op', op: '÷' }, kind: 'op', a11y: 'Divide' },
  ...['7', '8', '9'].map((d) => ({ label: d, action: { type: 'digit', digit: d } as CalcAction })),
  { label: '×', action: { type: 'op', op: '×' }, kind: 'op', a11y: 'Multiply' },
  ...['4', '5', '6'].map((d) => ({ label: d, action: { type: 'digit', digit: d } as CalcAction })),
  { label: '−', action: { type: 'op', op: '−' }, kind: 'op', a11y: 'Minus' },
  ...['1', '2', '3'].map((d) => ({ label: d, action: { type: 'digit', digit: d } as CalcAction })),
  { label: '+', action: { type: 'op', op: '+' }, kind: 'op', a11y: 'Plus' },
  { label: '0', action: { type: 'digit', digit: '0' } },
  { label: '.', action: { type: 'decimal' }, a11y: 'Decimal point' },
  { label: '⌫', action: { type: 'backspace' }, a11y: 'Delete' },
  { label: '=', action: { type: 'equals' }, kind: 'eq', a11y: 'Equals' },
];

/** Web: a mouse click presses the key without focusing it, so Enter still means "=" afterwards. */
const noFocus = Platform.OS === 'web' ? ({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object) : {};

const keyMap: Record<string, CalcAction> = {
  '+': { type: 'op', op: '+' }, '-': { type: 'op', op: '−' }, '*': { type: 'op', op: '×' }, x: { type: 'op', op: '×' }, '/': { type: 'op', op: '÷' },
  Enter: { type: 'equals' }, '=': { type: 'equals' }, '.': { type: 'decimal' }, ',': { type: 'decimal' }, '%': { type: 'percent' },
  Backspace: { type: 'backspace' }, Escape: { type: 'clear' }, Delete: { type: 'clear' },
};

export function CalcScreen() {
  const c = useTheme();
  const state = useCalc(useShallow((s) => ({ tokens: s.tokens, entry: s.entry, tape: s.tape, error: s.error, justEvaluated: s.justEvaluated, past: s.past })));
  const send = useCalc((s) => s.dispatch);
  const dispatch = useCallback((a: CalcAction) => { send(a); play(a.type === 'equals' ? 'equals' : a.type === 'undo' ? 'undo' : 'tap'); }, [send]);
  const createNote = useNotes((s) => s.create);
  const setTab = useUI((s) => s.setTab);
  const showToast = useUI((s) => s.showToast);
  const tourOpen = useUI((s) => s.tourOpen);
  const tapeRef = useRef<ScrollViewInstance>(null);
  const win = useWindowDimensions();
  const compact = win.height < 760;
  const short = win.height < 640; // small phones, or a browser with its bars showing: all five rows still fit
  const tiny = win.width < 350;
  const narrow = win.width < 385;

  const value = displayValue({ ...state, past: [] });
  // the whole sum with its answer so far: 120 × 3 already says = 360
  const total = liveTotal(state);
  const typing = state.tokens.length > 0 && state.entry !== '';
  const expr = `${exprString(state.tokens)}${typing ? ` ${formatNumber(state.entry)}` : ''}`;
  const soFar = typing && total !== null ? `= ${formatNumber(normalize(total))}` : '';

  // physical keyboard on the web
  useEffect(() => {
    if (Platform.OS !== 'web' || tourOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (layerOpen() || selectLanding(useUI.getState())) return; // a panel or the landing is on top
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); dispatch({ type: 'undo' }); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // Enter on a button reached with Tab presses that button (keys clicked with a mouse don't take the focus)
      if (e.key === 'Enter' && target?.closest('button, a, [role="button"]')) return;
      const a: CalcAction | undefined = /^\d$/.test(e.key) ? { type: 'digit', digit: e.key } : keyMap[e.key];
      if (a) { e.preventDefault(); dispatch(a); }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (layerOpen() || selectLanding(useUI.getState()) || (e.target as HTMLElement | null)?.closest?.('input, textarea')) return;
      const n = readNumber(e.clipboardData?.getData('text') ?? '');
      e.preventDefault();
      if (n === null) showToast({ message: "That isn't a number the calculator can use" });
      else dispatch({ type: 'use', value: n });
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('paste', onPaste); };
  }, [dispatch, tourOpen, showToast]);

  const mode = useRates((s) => s.mode);
  const converting = mode !== 'calc';
  const inMoney = useConversion(total);
  const inUnits = useUnitConversion(total);
  const conversion = mode === 'units' ? inUnits : inMoney;
  const nothingYet = mode === 'units' ? 'Type an amount to convert first.' : 'No rate for this yet. Try again when you are online.';

  const saveConversion = () => {
    if (!conversion) return showToast({ message: nothingYet });
    createNote({ title: `${conversion.line.expr} = ${conversion.line.result}`, body: `${conversion.rateText}\n`, calc: [conversion.line] });
    setTab('notes');
    showToast({ message: 'Saved the conversion to a new note' });
  };

  const sendToCalc = () => {
    if (!conversion) return showToast({ message: nothingYet });
    dispatch({ type: 'load', value: conversion.value, line: conversion.line });
    useRates.getState().setMode('calc');
  };

  const tip = () => {
    if (total === null || total < 0.01 || total > 1e9) return showToast({ message: 'Type the bill first, then tap Tip & split.' });
    useCalcSheet.setState({ open: 'tip' });
  };

  const copy = async () => {
    if (converting && conversion) {
      await Clipboard.setStringAsync(String(conversion.value));
      return showToast({ message: `Copied ${conversion.line.result}` });
    }
    if (state.error || converting) return showToast({ message: 'Nothing to copy yet' });
    await Clipboard.setStringAsync(value.replace(/,/g, ''));
    showToast({ message: `Copied ${value}` });
  };

  const actions = [
    ...(converting ? [
      { label: narrow ? 'Save' : 'Save to note', a11y: 'Save to note', onPress: saveConversion, primary: true, ref: 'calc.save', grow: 1.35 },
      { label: narrow ? 'To calc' : 'Use in calc', a11y: 'Use in calculator', onPress: sendToCalc, grow: 1.2 },
    ] : [
      { label: tiny ? 'Save' : 'Save result', a11y: 'Save result', onPress: () => saveTape(false), primary: true, ref: 'calc.save', grow: 1.35 },
      { label: tiny ? 'Tip' : 'Tip & split', a11y: 'Tip and split', onPress: tip, ref: 'calc.tip', grow: 1.15 },
    ]),
    { label: 'Undo', onPress: () => dispatch({ type: 'undo' }), disabled: !state.past.length, ref: 'calc.undo' },
    { label: 'Copy', onPress: copy },
  ];

  const saveRef = useTourTarget('calc.save');
  const undoRef = useTourTarget('calc.undo');
  const tipRef = useTourTarget('calc.tip');

  return (
    <View style={{ flex: 1 }}>
      <Header label="Calculator" left={<ModeSwitch />} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.pad, short && styles.padShort]} alwaysBounceVertical={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View ref={useTourTarget(mode === 'money' ? 'calc.money' : mode === 'units' ? 'calc.units' : 'calc.display')} style={[styles.display, compact && styles.displayCompact, short && styles.displayShort, { backgroundColor: c.card, borderColor: c.edge }]}>
          {mode === 'money' ? <CurrencyDisplay state={state} conversion={conversion} compact={compact} short={short} />
            : mode === 'units' ? <UnitDisplay state={state} conversion={conversion} compact={compact} short={short} /> : (<>
          <ScrollView ref={tapeRef} style={[styles.tape, compact && { maxHeight: short ? 20 : 40 }]} contentContainerStyle={{ justifyContent: 'flex-end', flexGrow: 1 }}
            onContentSizeChange={() => tapeRef.current?.scrollToEnd({ animated: true })} accessibilityLabel="Calculation tape">
            {state.tape.length === 0 ? <Text style={[styles.tapeLine, { color: c.muted }]}>Your tape will appear here</Text> : null}
            {state.tape.slice(-20).map((l, i) => (
              <Animated.Text key={`${state.tape.length}-${i}`} entering={FadeInUp.duration(200)} style={[styles.tapeLine, { color: c.muted }]} numberOfLines={1}>
                {l.expr} = <Text style={{ color: c.ink }}>{l.result}</Text>
              </Animated.Text>
            ))}
          </ScrollView>
          <View style={[styles.exprRow, short && state.tape.length > 0 && { paddingLeft: 84 }]}>
            <Text style={[styles.expr, { color: c.violet, flexShrink: 1 }]} numberOfLines={1}>{expr || ' '}</Text>
            {soFar ? <Text style={[styles.expr, { color: c.ink, marginLeft: 9 }]} numberOfLines={1}>{soFar}</Text> : null}
          </View>
          <Animated.Text
            key={value}
            entering={FadeInDown.duration(140)}
            style={[styles.value, { color: state.error ? c.danger : c.ink, fontSize: (value.length > 12 ? 34 : value.length > 9 ? 42 : 52) - (short ? 14 : compact ? 8 : 0) }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            accessibilityLiveRegion="polite"
            accessibilityLabel={`Display ${value}`}
          >
            {value}
          </Animated.Text>
          {state.tape.length > 0 ? (
            <Bouncy {...noFocus} onPress={() => useCalcSheet.setState({ open: 'tape' })} accessibilityRole="button" accessibilityLabel={`Open the tape, ${state.tape.length} ${state.tape.length === 1 ? 'line' : 'lines'}`} hitSlop={8}
              style={[styles.tapeBtn, short && { top: 6 }, { borderColor: c.edge, backgroundColor: c.cardAlt }]}>
              <Text style={[styles.actionText, { color: c.ink }]}>Tape {state.tape.length}</Text>
            </Bouncy>
          ) : null}
          </>)}
        </View>

        <View style={[styles.actions, short && { marginVertical: 7 }]}>
          {actions.map((a) => (
            <Bouncy
              key={a.label}
              {...noFocus}
              ref={a.ref === 'calc.save' ? saveRef : a.ref === 'calc.undo' ? undoRef : a.ref === 'calc.tip' ? tipRef : undefined}
              onPress={a.onPress}
              disabled={a.disabled}
              accessibilityRole="button"
              accessibilityLabel={(a as { a11y?: string }).a11y ?? a.label}
              aria-disabled={!!a.disabled}
              style={[styles.action, short && { minHeight: 38 }, { flexGrow: (a as { grow?: number }).grow ?? 1 }, { borderColor: c.edge, backgroundColor: a.primary ? c.lime : c.card, opacity: a.disabled ? 0.4 : 1 }]}
            >
              <Text style={[styles.actionText, { color: a.primary ? c.onLime : c.ink }]} numberOfLines={1} adjustsFontSizeToFit>{a.label}</Text>
            </Bouncy>
          ))}
        </View>

        <Animated.View layout={LinearTransition} style={[styles.keys, short && styles.keysShort]}>
          {[0, 1, 2, 3, 4].map((row) => (
          <View key={row} style={[styles.keyRow, short && styles.keyRowShort]}>
          {keys.slice(row * 4, row * 4 + 4).map((k) => {
            const isOp = k.kind === 'op';
            const active = isOp && state.entry === '' && state.tokens.length > 0 && (state.tokens[state.tokens.length - 1] as { value: Op }).value === (k.action as { op: Op }).op;
            const content = <Text style={[styles.keyText, { color: k.kind === 'eq' ? c.onEq : isOp ? (active ? c.onLime : c.onSoft) : c.ink }]}>{k.label}</Text>;
            return (
              <Bouncy
                key={k.label}
                {...noFocus}
                accessibilityRole="button"
                accessibilityLabel={k.a11y ?? k.label}
                aria-pressed={active}
                onPress={() => dispatch(k.action)}
                onLongPress={k.label === '⌫' ? () => dispatch({ type: 'clear' }) : undefined}
                scaleTo={0.9}
                style={[styles.key, {
                  borderColor: c.edge,
                  backgroundColor: isOp ? (active ? c.lime : c.soft) : k.kind === 'fn' ? c.cardAlt : c.card,
                }]}
              >
                {k.kind === 'eq' ? (
                  <LinearGradient colors={c.eq} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.eq}>{content}</LinearGradient>
                ) : content}
              </Bouncy>
            );
          })}
          </View>
          ))}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = themed({
  pad: { paddingHorizontal: 20, paddingTop: 14, flexGrow: 1, paddingBottom: 16 },
  padShort: { paddingTop: 8, paddingBottom: 6 },
  displayShort: { paddingTop: 8, paddingBottom: 8 },
  display: { borderWidth: stroke, borderRadius: radius.lg, padding: 16, paddingTop: 12, minHeight: 170 },
  displayCompact: { minHeight: 0, paddingVertical: 10 },
  tape: { maxHeight: 74 },
  tapeLine: { fontFamily: font.mono, fontSize: 13, lineHeight: 20, textAlign: 'right' },
  expr: { fontFamily: font.monoBold, fontSize: 14, textAlign: 'right', marginTop: 4, minHeight: 18 },
  value: { fontFamily: font.black, textAlign: 'right', letterSpacing: -1.5, marginTop: 2 },
  tapeBtn: { position: 'absolute', left: 12, top: 12, minHeight: 32, paddingHorizontal: 12, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  exprRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  actions: { flexDirection: "row", gap: 6, marginVertical: 10 },
  action: { flexGrow: 1, flexBasis: 0, minHeight: 44, borderWidth: stroke, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  actionText: { fontFamily: font.bold, fontSize: 13 },
  // minHeight: when even the smallest keys don't fit (a phone on its side), the screen scrolls
  keys: { flex: 1, gap: 9, maxHeight: 420, minHeight: 266 },
  keysShort: { gap: 5, minHeight: 180 },
  keyRowShort: { gap: 7, minHeight: 32 },
  keyRow: { flex: 1, flexDirection: "row", gap: 9, maxHeight: 76, minHeight: 46 },
  key: { flex: 1, borderWidth: stroke, borderRadius: radius.md + 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  keyText: { fontFamily: font.bold, fontSize: 22 },
  eq: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
