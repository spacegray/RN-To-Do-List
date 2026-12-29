import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { Swap } from './Icons';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { displayValue, exprString, formatNumber, liveTotal, normalize, type CalcState, type TapeLine } from '../lib/calc';

/** An amount and what it comes to, in money or in units: the calculator can save it, copy it or carry it on. */
export type Conversion = { value: number; line: TapeLine; rateText: string };
export type ConvertState = Pick<CalcState, 'tokens' | 'entry' | 'error'>;
type Side = { code: string; name: string };

/** A converter's display: the amount from the keypad on top, what it comes to below, and a line of small print. */
export function ConvertDisplay({ state, from, to, what, result, compact, short, onPick, onSwap, children }: {
  state: ConvertState; from: Side; to: Side; /** "currency" or "unit" */ what: string; result: string | null; compact: boolean; short: boolean;
  onPick: (side: 'from' | 'to') => void; onSwap: () => void; /** the small print */ children: ReactNode;
}) {
  const c = useTheme();
  const summing = state.tokens.length > 0;
  const total = liveTotal(state);
  const top = state.error ?? (summing && total !== null ? formatNumber(normalize(total)) : displayValue({ ...state, tape: [], justEvaluated: false, past: [] }));
  const expr = summing ? `${exprString(state.tokens)}${state.entry !== '' ? ` ${formatNumber(state.entry)}` : ''}` : '';
  const size = (s: string) => (s.length > 15 ? 18 : s.length > 11 ? 23 : s.length > 8 ? 29 : 34) - (short ? 8 : compact ? 3 : 0);

  const row = (side: 'from' | 'to', { code, name }: Side, value: string) => (
    <View style={[styles.row, short && { minHeight: 36 }]}>
      <Bouncy accessibilityRole="button" accessibilityLabel={`${side === 'from' ? 'From' : 'To'} ${name}. Change ${what}`} onPress={() => onPick(side)}
        hitSlop={4} style={[styles.code, short && { minHeight: 36 }, { borderColor: c.edge, backgroundColor: side === 'from' ? c.card : c.lime }]}>
        <Text style={[styles.codeText, { color: side === 'from' ? c.ink : c.onLime }]}>{code} ▾</Text>
      </Bouncy>
      <Text style={[styles.amount, { fontSize: size(value), color: side === 'from' && state.error ? c.danger : c.ink }]} numberOfLines={1} adjustsFontSizeToFit
        accessibilityLabel={`${value} ${name}`} accessibilityLiveRegion={side === 'to' ? 'polite' : 'none'}>{value}</Text>
    </View>
  );

  return (
    <View style={{ gap: short ? 1 : compact ? 4 : 8 }}>
      {row('from', from, top)}
      <View style={[styles.middle, short && { height: 28 }]}>
        <Bouncy accessibilityRole="button" accessibilityLabel={`Swap: convert ${to.code} to ${from.code}`} hitSlop={6} onPress={onSwap} style={[styles.swap, short && { width: 28, height: 28 }, { borderColor: c.edge, backgroundColor: c.soft }]}>
          <Swap size={16} color={c.onSoft} />
        </Bouncy>
        <View style={[styles.line, { backgroundColor: c.muted }]} />
        {expr ? <Text style={[styles.expr, { color: c.violet }]} numberOfLines={1}>{expr}</Text> : null}
      </View>
      {row('to', to, result ?? '–')}
      <View style={[styles.foot, short && { marginTop: 3 }]}>{children}</View>
    </View>
  );
}

const styles = themed({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  code: { minHeight: 44, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center' },
  codeText: { fontFamily: font.black, fontSize: 15 },
  amount: { flex: 1, fontFamily: font.black, textAlign: 'right', letterSpacing: -0.8 },
  middle: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 32 },
  swap: { width: 32, height: 32, marginLeft: 22, borderRadius: 16, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, height: 1, opacity: 0.35 },
  expr: { fontFamily: font.monoBold, fontSize: 13, maxWidth: '65%' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 18 },
});
