import { useEffect, useState } from 'react';
import { Platform, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { Bouncy } from './Bouncy';
import { ConvertDisplay, type Conversion, type ConvertState } from './ConvertDisplay';
import { SheetFrame } from './Shelf';
import { useTourTarget } from './tour';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke, type } from '../theme/tokens';
import { themed } from '../theme/styles';
import { useRates, type CalcMode } from '../store/rates';
import { formatNumber, normalize } from '../lib/calc';
import { CURRENCIES, formatMoney, formatRate, formatRateDate, pairDate, rateFor, roundMoney, searchCurrencies } from '../lib/currency';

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

const MODES: { key: CalcMode; label: string; narrow?: string; short: string; a11y: string }[] = [
  { key: 'calc', label: 'Calc', short: '=', a11y: 'Calculator' },
  { key: 'money', label: 'Currency', narrow: '$€', short: '$€', a11y: 'Currency converter' },
  { key: 'units', label: 'Units', short: 'km', a11y: 'Unit converter' },
];

/** Calculator, currency or units, in the header where the screen's name would be. */
export function ModeSwitch() {
  const c = useTheme();
  const { mode, setMode } = useRates(useShallow((s) => ({ mode: s.mode, setMode: s.setMode })));
  const { width } = useWindowDimensions();
  return (
    <View ref={useTourTarget('calc.mode')} style={[styles.modes, { borderColor: c.edge, backgroundColor: c.card }]} accessibilityRole="radiogroup" accessibilityLabel="Calculator mode">
      {MODES.map((m) => (
        <Bouncy key={m.key} accessibilityRole="radio" aria-checked={mode === m.key} accessibilityLabel={m.a11y} onPress={() => setMode(m.key)}
          style={[styles.mode, { backgroundColor: mode === m.key ? c.tab : 'transparent' }]}>
          <Text style={[styles.modeText, { color: mode === m.key ? c.onTab : c.ink }]}>{width < 350 ? m.short : width < 385 ? m.narrow ?? m.label : m.label}</Text>
        </Bouncy>
      ))}
    </View>
  );
}

/** The converter's display, with the rate it used and the day it's from. */
export function CurrencyDisplay({ state, conversion, compact, short }: { state: ConvertState; conversion: Conversion | null; compact: boolean; short: boolean }) {
  const c = useTheme();
  const { from, to, rates, status, swap, refresh } = useRates(useShallow((s) => ({ from: s.from, to: s.to, rates: s.rates, status: s.status, swap: s.swap, refresh: s.refresh })));

  useEffect(() => { void refresh(); }, [refresh]);

  const tiny = useWindowDimensions().width < 350;
  return (
    <ConvertDisplay state={state} from={{ code: from, name: CURRENCIES[from] }} to={{ code: to, name: CURRENCIES[to] }} what="currency"
      result={conversion ? conversion.line.result.slice(0, -to.length - 1) : null} compact={compact} short={short}
      onPick={(picking) => useRates.setState({ picking })} onSwap={swap}>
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
    </ConvertDisplay>
  );
}

type Ask = { title: string; current: string; run: (code: string) => void };
const useAsk = create<{ ask: Ask | null }>()(() => ({ ask: null }));
/** Opens the currency list for something other than the converter. */
export const chooseCurrency = (title: string, current: string, run: (code: string) => void) => useAsk.setState({ ask: { title, current, run } });

function Picker({ title, current, run, close }: Ask & { close: () => void }) {
  const c = useTheme();
  const recent = useRates((s) => s.recent);
  const [q, setQ] = useState('');
  const choose = (code: string) => { run(code); close(); };
  const found = searchCurrencies(q);

  const option = (code: string) => (
    <Bouncy key={code} accessibilityRole="button" aria-pressed={code === current} accessibilityLabel={`${CURRENCIES[code]}, ${code}`} scaleTo={0.98} onPress={() => choose(code)}
      style={[styles.option, { borderColor: c.edge, backgroundColor: code === current ? c.lime : c.card }]}>
      <Text style={[styles.optionCode, { color: code === current ? c.onLime : c.ink }]}>{code}</Text>
      <Text style={[type.body, { color: code === current ? c.onLime : c.ink, flex: 1 }]} numberOfLines={1}>{CURRENCIES[code]}</Text>
    </Bouncy>
  );

  return (
    <SheetFrame title={title} onClose={close}>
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
  const { picking, from, to, pick } = useRates(useShallow((s) => ({ picking: s.picking, from: s.from, to: s.to, pick: s.pick })));
  const ask = useAsk((s) => s.ask);
  if (ask) return <Picker {...ask} close={() => useAsk.setState({ ask: null })} />;
  return picking ? <Picker key={picking} title={picking === 'from' ? 'Convert from' : 'Convert to'} current={picking === 'from' ? from : to} run={(code) => pick(picking, code)} close={() => useRates.setState({ picking: null })} /> : null;
}

const styles = themed({
  modes: { flexDirection: 'row', borderWidth: stroke, borderRadius: radius.pill, padding: 2 },
  mode: { minHeight: 36, minWidth: 36, paddingHorizontal: 9, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  modeText: { fontFamily: font.bold, fontSize: 12 },
  code: { minHeight: 44, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  codeText: { fontFamily: font.black, fontSize: 15 },
  note: { fontFamily: font.mono, fontSize: 11, lineHeight: 15, flex: 1 },
  retry: { fontFamily: font.bold, fontSize: 13, textDecorationLine: 'underline' },
  search: { height: 48, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 18, fontFamily: font.medium, fontSize: 16 },
  section: { marginTop: 14, marginBottom: 8 },
  recent: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14 },
  optionCode: { fontFamily: font.monoBold, fontSize: 14, width: 40 },
});
