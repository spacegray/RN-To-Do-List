import { useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { Bouncy } from './Bouncy';
import { ConvertDisplay, type Conversion, type ConvertState } from './ConvertDisplay';
import { SheetFrame } from './Shelf';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke, type } from '../theme/tokens';
import { themed } from '../theme/styles';
import { useUnits } from '../store/units';
import { formatNumber, liveTotal, normalize } from '../lib/calc';
import { KINDS, KIND_KEYS, UNITS, convertUnit, formula, searchUnits, unitsOf } from '../lib/units';

const pretty = (n: number) => formatNumber(normalize(n));

/** The calculator's running total in the other unit. Null while there's no amount, or when it can't exist. */
export function useUnitConversion(amount: number | null): Conversion | null {
  const { from, to } = useUnits(useShallow((s) => ({ from: s.from, to: s.to })));
  const value = amount === null ? null : convertUnit(amount, from, to);
  if (amount === null || value === null) return null;
  return {
    value,
    line: { expr: `${pretty(amount)} ${from}`, result: `${pretty(value)} ${to}` },
    rateText: formula(from, to) ?? `1 ${from} = ${pretty(convertUnit(1, from, to) ?? 0)} ${to}`,
  };
}

export function UnitDisplay({ state, conversion, compact, short }: { state: ConvertState; conversion: Conversion | null; compact: boolean; short: boolean }) {
  const c = useTheme();
  const { from, to, swap } = useUnits(useShallow((s) => ({ from: s.from, to: s.to, swap: s.swap })));
  const tooCold = !conversion && !state.error && UNITS[from].kind === 'temperature' && liveTotal(state) !== null;
  return (
    <ConvertDisplay state={state} from={{ code: from, name: UNITS[from].name }} to={{ code: to, name: UNITS[to].name }} what="unit"
      result={conversion ? pretty(conversion.value) : null} compact={compact} short={short} onPick={(picking) => useUnits.setState({ picking })} onSwap={swap}>
      <Text style={[styles.note, { color: c.muted }]} numberOfLines={1}>{conversion?.rateText ?? (tooCold ? 'Nothing can be that cold.' : ' ')}</Text>
    </ConvertDisplay>
  );
}

function Picker({ side }: { side: 'from' | 'to' }) {
  const c = useTheme();
  const { current, pick } = useUnits(useShallow((s) => ({ current: s[side], pick: s.pick })));
  const [kind, setKind] = useState(UNITS[current].kind);
  const [q, setQ] = useState('');
  const close = () => useUnits.setState({ picking: null });
  const choose = (unit: string) => { pick(side, unit); close(); };
  const searching = q.trim() !== '';
  const found = searching ? searchUnits(q) : unitsOf(kind);

  return (
    <SheetFrame title={side === 'from' ? 'Convert from' : 'Convert to'} onClose={close}>
      <TextInput value={q} onChangeText={setQ} placeholder="Search: cups, pounds, km" placeholderTextColor={c.muted} accessibilityLabel="Search units"
        autoCorrect={false} autoCapitalize="none" returnKeyType="done" onSubmitEditing={() => { if (searching && found.length) choose(found[0]); }}
        style={[styles.search, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
      {searching ? null : (
        <View style={styles.kinds} accessibilityRole="radiogroup" accessibilityLabel="What to measure">
          {KIND_KEYS.map((k) => (
            <Bouncy key={k} accessibilityRole="radio" aria-checked={k === kind} accessibilityLabel={KINDS[k].label} onPress={() => setKind(k)}
              style={[styles.kind, { borderColor: c.edge, backgroundColor: k === kind ? c.tab : c.card }]}>
              <Text style={[styles.kindText, { color: k === kind ? c.onTab : c.ink }]}>{KINDS[k].label}</Text>
            </Bouncy>
          ))}
        </View>
      )}
      <View style={{ gap: 6, marginTop: 12 }}>
        {found.map((u) => (
          <Bouncy key={u} accessibilityRole="button" aria-pressed={u === current} accessibilityLabel={`${UNITS[u].name}, ${u}`} scaleTo={0.98} onPress={() => choose(u)}
            style={[styles.option, { borderColor: c.edge, backgroundColor: u === current ? c.lime : c.card }]}>
            <Text style={[styles.optionCode, { color: u === current ? c.onLime : c.ink }]}>{u}</Text>
            <Text style={[type.body, { color: u === current ? c.onLime : c.ink, flex: 1 }]} numberOfLines={1}>{UNITS[u].name}</Text>
          </Bouncy>
        ))}
      </View>
      {found.length ? null : <Text style={[type.body, { color: c.muted, textAlign: 'center', paddingVertical: 24 }]}>No unit matches “{q.trim()}”.</Text>}
    </SheetFrame>
  );
}

/** Rendered once at the app root, so the sheet covers the tab bar. */
export function UnitPickerHost() {
  const picking = useUnits((s) => s.picking);
  return picking ? <Picker key={picking} side={picking} /> : null;
}

const styles = themed({
  note: { fontFamily: font.mono, fontSize: 11, lineHeight: 15, flex: 1 },
  search: { height: 48, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 18, fontFamily: font.medium, fontSize: 16 },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  kind: { minHeight: 44, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  kindText: { fontFamily: font.bold, fontSize: 14 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14 },
  optionCode: { fontFamily: font.monoBold, fontSize: 14, width: 58 },
});
