import { useEffect, useState } from 'react';
import { Platform, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { Bouncy } from './Bouncy';
import { Swap } from './Icons';
import { SheetFrame } from './Shelf';
import { useTourTarget } from './tour';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke, type } from '../theme/tokens';
import { themed } from '../theme/styles';
import { useRates } from '../store/rates';
import { displayValue, exprString, formatNumber, liveTotal, normalize, type CalcState, type TapeLine } from '../lib/calc';
import { CURRENCIES, formatMoney, formatRate, formatRateDate, pairDate, rateFor, roundMoney, searchCurrencies } from '../lib/currency';

export type Conversion = { value: number; line: TapeLine; rateText: string };

/** The calculator's running total in the other currency. Null while there's no amount or no rate for the pair. */
export function useConversion(amount: number | null): Conversion | null {
  const { rates, from, to } = useRates(useShallow((s) => ({ rates: s.rates, from: s.from, to: s.to })));
  const rate = rateFor(rates, from, to);
  const date = pairDate(rates, from, to);
  if (amount === null || rate === null || !date) return null;
  return {
    value: roundMoney(amount * rate, to),
    line: { expr: `${formatNumber(normalize(amount))} ${from}`, result: `${formatMoney(amount * rate, to)} ${to}` },
    rateText: `1 ${from} = ${formatRate(rate)} ${to} · ${formatRateDate(date)}`,
  };
}

/** Calculator or currency, in the header where the screen's name would be. */
export function ModeSwitch() {
  const c = useTheme();
  const { on, setOn } = useRates(useShallow((s) => ({ on: s.on, setOn: s.setOn })));
  const tiny = useWindowDimensions().width < 360;
  return (
    <View ref={useTourTarget('calc.mode')} style={[styles.modes, { borderColor: c.edge, backgroundColor: c.card }]} accessibilityRole="radiogroup" accessibilityLabel="Calculator mode">
      {[{ key: false, label: 'Calc', short: '=', a11y: 'Calculator' }, { key: true, label: 'Currency', short: '$€', a11y: 'Currency converter' }].map((m) => (
        <Bouncy key={m.label} accessibilityRole="radio" aria-checked={on === m.key} accessibilityLabel={m.a11y} onPress={() => setOn(m.key)}
          style={[styles.mode, { backgroundColor: on === m.key ? c.tab : 'transparent' }]}>
          <Text style={[styles.modeText, { color: on === m.key ? c.onTab : c.ink }]}>{tiny ? m.short : m.label}</Text>
        </Bouncy>
      ))}
    </View>
  );
}

/** The converter's display: the amount from the keypad on top, the same money in the other currency below. */
export function CurrencyDisplay({ state, conversion, compact, short }: { state: Pick<CalcState, 'tokens' | 'entry' | 'error'>; conversion: Conversion | null; compact: boolean; short: boolean }) {
  const c = useTheme();
  const { from, to, rates, status, swap, refresh } = useRates(useShallow((s) => ({ from: s.from, to: s.to, rates: s.rates, status: s.status, swap: s.swap, refresh: s.refresh })));

  useEffect(() => { void refresh(); }, [refresh]);

  const tiny = useWindowDimensions().width < 350;
  const summing = state.tokens.length > 0;
  const total = liveTotal(state);
  const top = state.error ?? (summing && total !== null ? formatNumber(normalize(total)) : displayValue({ ...state, tape: [], justEvaluated: false, past: [] }));
  const expr = summing ? `${exprString(state.tokens)}${state.entry !== '' ? ` ${formatNumber(state.entry)}` : ''}` : '';
  const bottom = conversion ? conversion.line.result.slice(0, -to.length - 1) : '–';
  const size = (s: string) => (s.length > 15 ? 18 : s.length > 11 ? 23 : s.length > 8 ? 29 : 34) - (short ? 8 : compact ? 3 : 0);

  const row = (side: 'from' | 'to', code: string, value: string) => (
    <View style={[styles.row, short && { minHeight: 36 }]}>
      <Bouncy accessibilityRole="button" accessibilityLabel={`${side === 'from' ? 'From' : 'To'} ${CURRENCIES[code]}. Change currency`} onPress={() => useRates.setState({ picking: side })}
        hitSlop={4} style={[styles.code, short && { minHeight: 36 }, { borderColor: c.edge, backgroundColor: side === 'from' ? c.card : c.lime }]}>
        <Text style={[styles.codeText, { color: side === 'from' ? c.ink : c.onLime }]}>{code} ▾</Text>
      </Bouncy>
      <Text style={[styles.amount, { fontSize: size(value), color: side === 'from' && state.error ? c.danger : c.ink }]} numberOfLines={1} adjustsFontSizeToFit
        accessibilityLabel={`${value} ${CURRENCIES[code]}`} accessibilityLiveRegion={side === 'to' ? 'polite' : 'none'}>{value}</Text>
    </View>
  );

  return (
    <View style={{ gap: short ? 1 : compact ? 4 : 8 }}>
      {row('from', from, top)}
      <View style={[styles.middle, short && { height: 28 }]}>
        <Bouncy accessibilityRole="button" accessibilityLabel={`Swap: convert ${to} to ${from}`} hitSlop={6} onPress={swap} style={[styles.swap, short && { width: 28, height: 28 }, { borderColor: c.edge, backgroundColor: c.pink }]}>
          <Swap size={16} color={c.onPink} />
        </Bouncy>
        <View style={[styles.line, { backgroundColor: c.muted }]} />
        {expr ? <Text style={[styles.expr, { color: c.violet }]} numberOfLines={1}>{expr}</Text> : null}
      </View>
      {row('to', to, bottom)}
      <View style={[styles.foot, short && { marginTop: 3 }]}>
        {status === 'failed' || !conversion ? (
          <>
            <Text style={[styles.note, { color: c.muted }]} numberOfLines={2} accessibilityLiveRegion="polite">
              {status === 'loading' ? 'Getting today\u2019s rates…'
                : status === 'failed' ? (rates && conversion ? `Couldn\u2019t update. ${conversion.rateText}` : 'Couldn\u2019t get the rates. Check your connection.')
                : ' '}
            </Text>
            {status === 'failed' ? (
              <Bouncy accessibilityRole="button" hitSlop={12} onPress={() => { void refresh(true); }}><Text style={[styles.retry, { color: c.violet }]}>Try again</Text></Bouncy>
            ) : null}
          </>
        ) : <Text style={[styles.note, { color: c.muted }]} numberOfLines={1}>{conversion.rateText}{tiny ? '' : ' · Frankfurter'}</Text>}
      </View>
    </View>
  );
}

function Picker({ side }: { side: 'from' | 'to' }) {
  const c = useTheme();
  const { current, recent, pick } = useRates(useShallow((s) => ({ current: s[side], recent: s.recent, pick: s.pick })));
  const [q, setQ] = useState('');
  const close = () => useRates.setState({ picking: null });
  const choose = (code: string) => { pick(side, code); close(); };
  const found = searchCurrencies(q);

  const option = (code: string) => (
    <Bouncy key={code} accessibilityRole="button" aria-pressed={code === current} accessibilityLabel={`${CURRENCIES[code]}, ${code}`} scaleTo={0.98} onPress={() => choose(code)}
      style={[styles.option, { borderColor: c.edge, backgroundColor: code === current ? c.lime : c.card }]}>
      <Text style={[styles.optionCode, { color: code === current ? c.onLime : c.ink }]}>{code}</Text>
      <Text style={[type.body, { color: code === current ? c.onLime : c.ink, flex: 1 }]} numberOfLines={1}>{CURRENCIES[code]}</Text>
    </Bouncy>
  );

  return (
    <SheetFrame title={side === 'from' ? 'Convert from' : 'Convert to'} onClose={close}>
      <TextInput value={q} onChangeText={setQ} placeholder="Search: peso, yen, GBP" placeholderTextColor={c.muted} accessibilityLabel="Search currencies"
        autoCorrect={false} returnKeyType="done" onSubmitEditing={() => { if (q.trim() && found.length) choose(found[0]); }}
        style={[styles.search, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
      {q.trim() ? null : (
        <>
          <Text style={[type.label, styles.section, { color: c.muted }]}>Recent</Text>
          <View style={styles.recent}>
            {recent.map((code) => (
              <Bouncy key={code} accessibilityRole="button" aria-pressed={code === current} accessibilityLabel={CURRENCIES[code]} onPress={() => choose(code)}
                style={[styles.code, { borderColor: c.edge, backgroundColor: code === current ? c.lime : c.card }]}>
                <Text style={[styles.codeText, { color: code === current ? c.onLime : c.ink }]}>{code}</Text>
              </Bouncy>
            ))}
          </View>
          <Text style={[type.label, styles.section, { color: c.muted }]}>All currencies</Text>
        </>
      )}
      <View style={{ gap: 6, marginTop: q.trim() ? 12 : 0 }}>{found.map(option)}</View>
      {found.length ? null : <Text style={[type.body, { color: c.muted, textAlign: 'center', paddingVertical: 24 }]}>No currency matches “{q.trim()}”.</Text>}
    </SheetFrame>
  );
}

/** Rendered once at the app root, so the sheet covers the tab bar. */
export function CurrencyPickerHost() {
  const picking = useRates((s) => s.picking);
  return picking ? <Picker key={picking} side={picking} /> : null;
}

const styles = themed({
  modes: { flexDirection: 'row', borderWidth: stroke, borderRadius: radius.pill, padding: 2 },
  mode: { minHeight: 36, minWidth: 36, paddingHorizontal: 9, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  modeText: { fontFamily: font.bold, fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  code: { minHeight: 44, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  codeText: { fontFamily: font.black, fontSize: 15 },
  amount: { flex: 1, fontFamily: font.black, textAlign: 'right', letterSpacing: -0.8 },
  middle: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 32 },
  swap: { width: 32, height: 32, marginLeft: 22, borderRadius: 16, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, height: 1, opacity: 0.35 },
  expr: { fontFamily: font.monoBold, fontSize: 13, maxWidth: '65%' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 18 },
  note: { fontFamily: font.mono, fontSize: 11, lineHeight: 15, flex: 1 },
  retry: { fontFamily: font.bold, fontSize: 13, textDecorationLine: 'underline' },
  search: { height: 48, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 18, fontFamily: font.medium, fontSize: 16 },
  section: { marginTop: 14, marginBottom: 8 },
  recent: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14 },
  optionCode: { fontFamily: font.monoBold, fontSize: 14, width: 40 },
});
