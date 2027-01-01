import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { chooseCurrency } from './Currency';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { curOf, moneyIn, parseAmount, PLAN, setCell, setRate, type NoteForm } from '../lib/noteForm';
import { CURRENCIES, formatRate, formatRateDate, pairDate, rateFor, roundMoney, signOf } from '../lib/currency';
import { useRates } from '../store/rates';

/* A plan's currency, and what its cost comes to in another one. */

type Spot = { form: NoteForm; g: number; r: number; /** the plan, for screen readers */ name: string; change: (to: (f: NoteForm) => NoteForm) => void };

/** Changes a cost's currency and keeps the day's rate with the trip, so its total is in dollars and stays put. */
async function switchTo(change: Spot['change'], g: number, r: number, code: string) {
  change((f) => setCell(f, g, r, PLAN.cur, code === 'USD' ? '' : code));
  await keepRate(change, code);
}
export async function keepRate(change: Spot['change'], code: string) {
  if (code === 'USD') return;
  await useRates.getState().refresh();
  const { rates } = useRates.getState();
  const [rate, date] = [rateFor(rates, code, 'USD'), pairDate(rates, code, 'USD')];
  if (rate && date) change((f) => setRate(f, code, rate, date));
}

/** "€ EUR", in front of the amount. */
export function CostCurrency({ form, g, r, name, change }: Spot) {
  const c = useTheme();
  const cur = curOf(form.g[g][r]);
  const sign = signOf(cur);
  return (
    <Bouncy accessibilityRole="button" accessibilityLabel={`Currency for ${name}: ${CURRENCIES[cur]}. Change`} onPress={() => chooseCurrency('Cost in', cur, (code) => { void switchTo(change, g, r, code); })}
      style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}>
      <Text style={[styles.text, { color: c.ink }]}>{sign ? `${sign} ${cur}` : cur} ▾</Text>
    </Bouncy>
  );
}

/** Opens from "Convert": the cost in another currency, with the rate and its day. */
export function CostConvert({ form, g, r, name, change }: Spot) {
  const c = useTheme();
  const { rates, status, refresh } = useRates();
  const cur = curOf(form.g[g][r]);
  const [want, setWant] = useState(cur === 'USD' ? 'EUR' : 'USD');
  const to = want === cur ? (cur === 'USD' ? 'EUR' : 'USD') : want;
  useEffect(() => { void refresh(); }, [refresh]);
  const amount = parseAmount(form.g[g][r][PLAN.cost]) ?? 0;
  const rate = rateFor(rates, cur, to);
  const date = pairDate(rates, cur, to);
  const swap = () => {
    if (!rate || amount <= 0) return;
    const n = roundMoney(amount * rate, to);
    change((f) => setCell(f, g, r, PLAN.cost, String(n)));
    void switchTo(change, g, r, to);
    setWant(cur);
  };
  return (
    <View style={[styles.box, { borderColor: c.edge, backgroundColor: c.card }]}>
      <View style={styles.row}>
        <Text accessibilityLiveRegion="polite" style={[styles.big, { color: c.ink }]}>
          {rate ? `${moneyIn(Math.round(amount * 100), cur)} = ${moneyIn(Math.round(roundMoney(amount * rate, to) * 100), to)}` : status === 'loading' ? "Getting today's rates…" : "Couldn't get the rates."}
        </Text>
        <Bouncy accessibilityRole="button" accessibilityLabel={`Convert ${name} to ${CURRENCIES[to]}. Change`} onPress={() => chooseCurrency('Convert to', to, setWant)} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.bg }]}>
          <Text style={[styles.text, { color: c.ink }]}>to {to} ▾</Text>
        </Bouncy>
      </View>
      {rate && date ? <Text style={[styles.small, { color: c.muted }]}>{`1 ${cur} = ${formatRate(rate)} ${to}, ${formatRateDate(date)}`}</Text> : null}
      {rate && amount > 0 ? <Text accessibilityRole="button" onPress={swap} style={[styles.link, { color: c.ink }]}>{`Change this cost to ${to}`}</Text>
        : !rate && status === 'failed' ? <Text accessibilityRole="button" onPress={() => { void refresh(true); }} style={[styles.link, { color: c.ink }]}>Try again</Text> : null}
    </View>
  );
}

const styles = themed({
  pill: { minHeight: minTap, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center', paddingHorizontal: 12 },
  text: { fontFamily: font.bold, fontSize: 14, lineHeight: 19 },
  box: { width: '100%', borderWidth: stroke, borderRadius: radius.md, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4, marginBottom: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  big: { fontFamily: font.black, fontSize: 18, lineHeight: 24, flexShrink: 1 },
  small: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, marginTop: 4 },
  link: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, textDecorationLine: 'underline', paddingVertical: 11 },
});
