import { useEffect, useRef, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { create } from 'zustand';
import { Bouncy } from './Bouncy';
import { RowPress } from './RowPress';
import { SheetFrame } from './Shelf';
import { liveTotal, readNumber } from '../lib/calc';
import { money, TEMPLATES } from '../lib/noteForm';
import { play } from '../lib/sounds';
import { DISCOUNTS, finalPrice, MAX_DISCOUNT, MAX_TAX, percentOf, priceLine, typedPercent } from '../lib/price';
import { canLocate, localTax, TAX_TROUBLE } from '../lib/salesTax';
import { MAX_PEOPLE, tipBill, tipLine, TIPS, tipSplit } from '../lib/tip';
import { useCalc } from '../store/calc';
import { useNotes } from '../store/notes';
import { useRates } from '../store/rates';
import { useUI } from '../store/ui';
import { themed } from '../theme/styles';
import { font, radius, stroke } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/** The calculator's sheets: every line of the tape, a tip and split, or a discount and tax for the number showing. */
export const useCalcSheet = create<{ open: 'tape' | 'tip' | 'price' | null }>()(() => ({ open: null }));
const close = () => useCalcSheet.setState({ open: null });
/** The most lines the sheet lists. The rest are still on the tape and in what's saved. */
const SHOWN = 100;

export function saveTape(all: boolean) {
  const { tape } = useCalc.getState();
  const { showToast, setTab } = useUI.getState();
  if (!tape.length) return showToast({ message: 'Press = first. Saved results come from the tape.' });
  const lines = all ? tape : tape.slice(-1);
  useNotes.getState().create({ title: all ? 'Calculation' : `= ${lines[0].result}`, calc: lines });
  setTab('notes');
  showToast({ message: all ? `Saved ${lines.length} ${lines.length === 1 ? 'line' : 'lines'} to a new note` : 'Saved the result to a new note' });
}

function Tape() {
  const c = useTheme();
  const tape = useCalc((s) => s.tape);
  const dispatch = useCalc((s) => s.dispatch);
  const clear = () => {
    dispatch({ type: 'clearTape' });
    play('remove');
    close();
    useUI.getState().showToast({ message: 'Tape cleared', action: { label: 'Undo', run: () => { if (!useCalc.getState().tape.length) useCalc.setState({ tape }); } } });
  };
  return (
    <SheetFrame title="Your tape" onClose={close}>
      <Text style={[styles.say, { color: c.muted }]}>Tap an answer to use it in the calculator.</Text>
      <View style={{ marginTop: 8 }}>
        {tape.slice(-SHOWN).reverse().map((l, i) => {
          const n = readNumber(l.result);
          return (
            <RowPress key={tape.length - i} disabled={n === null} accessibilityRole="button" accessibilityLabel={`${l.expr} equals ${l.result}. Use ${l.result}`}
              onPress={() => { if (n === null) return; dispatch({ type: 'use', value: n }); play('tap'); close(); }} style={[styles.row, { borderColor: c.grid }]}>
              <Text style={[styles.expr, { color: c.muted }]} numberOfLines={2}>{l.expr}</Text>
              <Text style={[styles.result, { color: c.ink }]}>{l.result}</Text>
            </RowPress>
          );
        })}
      </View>
      <View style={styles.actions}>
        <Bouncy accessibilityRole="button" onPress={() => { close(); saveTape(true); }} style={[styles.go, { borderColor: c.edge, backgroundColor: c.lime }]}>
          <Text style={[styles.goText, { color: c.onLime }]}>Save tape to a note</Text>
        </Bouncy>
        <Bouncy accessibilityRole="button" onPress={clear} style={[styles.go, { borderColor: c.edge, backgroundColor: c.card }]}>
          <Text style={[styles.goText, { color: c.danger }]}>Clear tape</Text>
        </Bouncy>
      </View>
    </SheetFrame>
  );
}

function Tip() {
  const c = useTheme();
  const dispatch = useCalc((s) => s.dispatch);
  const [amount] = useState(() => liveTotal(useCalc.getState()) ?? 0);
  const [percent, setPercent] = useState<number>(20);
  const [people, setPeople] = useState(2);
  const t = tipSplit(amount, percent, people);
  const step = (by: number, label: string) => {
    const off = people + by < 1 || people + by > MAX_PEOPLE;
    return (
      <Bouncy accessibilityRole="button" accessibilityLabel={by > 0 ? 'One more person' : 'One fewer person'} disabled={off} aria-disabled={off} onPress={() => { setPeople(people + by); play('tap'); }}
        style={[styles.step, { borderColor: c.edge, backgroundColor: c.card, opacity: off ? 0.4 : 1 }]}>
        <Text style={[styles.stepText, { color: c.ink }]}>{label}</Text>
      </Bouncy>
    );
  };
  const keep = () => {
    dispatch({ type: 'load', value: t.each / 100, line: tipLine(t, percent, people) });
    play('equals');
    close();
  };
  const bill = () => {
    close();
    const { folder, title } = TEMPLATES.split;
    useNotes.getState().create({ title: title(new Date()), folder, ...tipBill(t, percent, people) });
  };
  return (
    <SheetFrame title="Tip and split" onClose={close}>
      <Text style={[styles.head, { color: c.ink, marginTop: 0 }]}>Tip on {money(t.bill)}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Tip">
        {TIPS.map((p) => (
          <Bouncy key={p} accessibilityRole="radio" aria-checked={p === percent} accessibilityLabel={p ? `${p} percent` : 'No tip'} onPress={() => { setPercent(p); play('tap'); }}
            style={[styles.chip, { borderColor: c.edge, backgroundColor: p === percent ? c.tab : c.card }]}>
            <Text style={[styles.goText, { color: p === percent ? c.onTab : c.ink }]}>{p ? `${p}%` : 'None'}</Text>
          </Bouncy>
        ))}
      </View>
      <View style={styles.people}>
        <Text style={[styles.head, { color: c.ink, marginTop: 0, flex: 1 }]}>People</Text>
        {step(-1, '−')}
        <Text style={[styles.count, { color: c.ink }]} accessibilityLiveRegion="polite" accessibilityLabel={`${people} ${people === 1 ? 'person' : 'people'}`}>{people}</Text>
        {step(1, '+')}
      </View>
      <View style={[styles.sum, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Text style={[styles.say, { color: c.muted }]}>{people > 1 ? 'Each person pays' : 'Total to pay'}</Text>
        <Text style={[styles.each, { color: c.ink }]} accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit>{money(t.each)}</Text>
        <Text style={[styles.say, { color: c.muted }]}>{`Tip ${money(t.tip)} · Total ${money(t.total)}${t.even ? '' : ' · Rounded up to the cent'}`}</Text>
      </View>
      <View style={styles.actions}>
        <Bouncy accessibilityRole="button" onPress={keep} style={[styles.go, { borderColor: c.edge, backgroundColor: c.lime }]}>
          <Text style={[styles.goText, { color: c.onLime }]}>Add to tape</Text>
        </Bouncy>
        <Bouncy accessibilityRole="button" onPress={bill} style={[styles.go, { borderColor: c.edge, backgroundColor: c.card }]}>
          <Text style={[styles.goText, { color: c.ink }]}>Make a bill</Text>
        </Bouncy>
      </View>
      <Text style={[styles.say, { color: c.muted, marginTop: 10 }]}>Make a bill opens Split a bill with these numbers, ready for names.</Text>
    </SheetFrame>
  );
}

/** The final price after a discount and sales tax. The tax rate is remembered for next time. */
function Price() {
  const c = useTheme();
  const dispatch = useCalc((s) => s.dispatch);
  const [amount] = useState(() => liveTotal(useCalc.getState()) ?? 0);
  const [discount, setDiscount] = useState('');
  const tax = useRates((s) => s.tax);
  const setTax = (rate: string, place = '') => useRates.setState({ tax: { rate, place } });
  const [finding, setFinding] = useState(false);
  const [trouble, setTrouble] = useState('');
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const d = percentOf(discount), rate = percentOf(tax.rate);
  const p = finalPrice(amount, d, rate);

  const find = async () => {
    if (finding) return;
    setFinding(true); setTrouble('');
    const was = useRates.getState().tax;
    const got = await localTax();
    if (!here.current) return;
    setFinding(false);
    if (typeof got === 'string') setTrouble(TAX_TROUBLE[got]);
    // a rate typed while we were looking wins
    else if (useRates.getState().tax === was) setTax(got.rate, got.place);
  };
  const keep = () => {
    dispatch({ type: 'load', value: p.total / 100, line: priceLine(p, d, rate) });
    play('equals');
    close();
  };
  const box = (label: string, value: string, max: number, change: (t: string) => void) => (
    <View style={[styles.box, { borderColor: c.edge, backgroundColor: c.card }]}>
      <TextInput value={value} onChangeText={(t) => { const ok = typedPercent(t, max); if (ok !== null) change(ok); }} placeholder="0" placeholderTextColor={c.muted}
        inputMode="decimal" selectTextOnFocus accessibilityLabel={`${label}, percent`} style={[styles.boxText, { color: c.ink }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
      <Text style={[styles.goText, { color: c.muted }]}>%</Text>
    </View>
  );
  const say = finding ? 'Finding your local rate…' : trouble || (tax.place ? `Tax rate: ${tax.place}. ` : '') + (rate ? 'Check it against your receipt.' : 'No tax added.');
  return (
    <SheetFrame title="Discount and sales tax" onClose={close}>
      <Text style={[styles.head, { color: c.ink, marginTop: 0 }]}>Price {money(p.price)}</Text>
      <View style={styles.people}>
        <Text style={[styles.head, { color: c.ink, marginTop: 0, flex: 1 }]}>Discount</Text>
        {box('Discount', discount, MAX_DISCOUNT, setDiscount)}
      </View>
      <View style={styles.chips}>
        {DISCOUNTS.map((x) => {
          const on = discount !== '' && d === Number(x);
          return (
            <Bouncy key={x} accessibilityRole="button" aria-pressed={on} accessibilityLabel={`${x} percent off`} onPress={() => { setDiscount(on ? '' : x); play('tap'); }}
              style={[styles.chip, { borderColor: c.edge, backgroundColor: on ? c.tab : c.card }]}>
              <Text style={[styles.goText, { color: on ? c.onTab : c.ink }]}>{x}%</Text>
            </Bouncy>
          );
        })}
      </View>
      <View style={styles.people}>
        <Text style={[styles.head, { color: c.ink, marginTop: 0, flex: 1 }]}>Sales tax</Text>
        {box('Sales tax', tax.rate, MAX_TAX, (t) => { setTrouble(''); setTax(t); })}
      </View>
      <View style={styles.chips}>
        {canLocate() ? (
          <Bouncy accessibilityRole="button" accessibilityLabel="Use my location for the sales tax" onPress={() => { void find(); }} style={[styles.chip, { flexGrow: 2, borderColor: c.edge, backgroundColor: c.card }]}>
            <Text style={[styles.goText, { color: c.ink }]}>Use my location</Text>
          </Bouncy>
        ) : null}
        <Bouncy accessibilityRole="button" onPress={() => { setTrouble(''); setTax('0'); play('tap'); }} style={[styles.chip, { borderColor: c.edge, backgroundColor: c.card }]}>
          <Text style={[styles.goText, { color: c.ink }]}>No tax</Text>
        </Bouncy>
      </View>
      <Text accessibilityLiveRegion="polite" style={[styles.say, { color: c.muted, marginTop: 8 }]}>{say}</Text>
      <View style={[styles.sum, { borderColor: c.edge, backgroundColor: c.card }]}>
        <Text style={[styles.say, { color: c.muted }]}>You pay</Text>
        <Text style={[styles.each, { color: c.ink }]} accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit>{money(p.total)}</Text>
        <Text style={[styles.say, { color: c.muted }]}>{[p.off ? `You save ${money(p.off)}` : '', p.off ? `Sale price ${money(p.sale)}` : '', `Tax ${money(p.tax)}`].filter(Boolean).join(' · ')}</Text>
      </View>
      <View style={styles.actions}>
        <Bouncy accessibilityRole="button" onPress={keep} style={[styles.go, { borderColor: c.edge, backgroundColor: c.lime }]}>
          <Text style={[styles.goText, { color: c.onLime }]}>Add to tape</Text>
        </Bouncy>
      </View>
    </SheetFrame>
  );
}

/** Rendered once at the app root, so the sheets cover the tab bar. */
export function CalcSheetsHost() {
  const open = useCalcSheet((s) => s.open);
  return open === 'tape' ? <Tape /> : open === 'tip' ? <Tip /> : open === 'price' ? <Price /> : null;
}

const styles = themed({
  say: { fontFamily: font.medium, fontSize: 15, lineHeight: 21 },
  head: { fontFamily: font.black, fontSize: 18, lineHeight: 24, marginTop: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8, paddingHorizontal: 8, borderBottomWidth: 1 },
  expr: { flex: 1, fontFamily: font.mono, fontSize: 14, lineHeight: 20 },
  result: { fontFamily: font.black, fontSize: 19, lineHeight: 25 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  go: { flexGrow: 1, minHeight: 50, paddingHorizontal: 16, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  goText: { fontFamily: font.bold, fontSize: 16, lineHeight: 21 },
  chips: { flexDirection: 'row', gap: 6, marginTop: 10 },
  chip: { flexGrow: 1, flexBasis: 0, minHeight: 48, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  people: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16 },
  step: { width: 48, height: 48, borderWidth: stroke, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: font.black, fontSize: 22, lineHeight: 26 },
  count: { minWidth: 44, textAlign: 'center', fontFamily: font.black, fontSize: 24, lineHeight: 30 },
  box: { width: 112, height: 48, flexDirection: 'row', alignItems: 'center', borderWidth: stroke, borderRadius: 14, paddingHorizontal: 12 },
  boxText: { flex: 1, minWidth: 0, height: '100%', fontFamily: font.bold, fontSize: 18, textAlign: 'right', paddingVertical: 0, paddingRight: 4 },
  sum: { borderWidth: stroke, borderRadius: radius.lg, padding: 16, marginTop: 16 },
  each: { fontFamily: font.black, fontSize: 44, lineHeight: 52, letterSpacing: -1 },
});
