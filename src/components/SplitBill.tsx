import { useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Bouncy } from './Bouncy';
import { linkProps } from './Links';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { setAbout, setPay, SPLIT, splitBy, splitHow, SPLITS, setTax, type NoteForm } from '../lib/noteForm';
import { PAY_WAYS, payLink, payWay } from '../lib/payWays';
import { canLocate, localTax } from '../lib/salesTax';
import { useUI } from '../store/ui';

/* The parts only a split bill has: where the tax rate comes from, the common splits, and how to pay. */

const INCLUDED = 'included';

type Props = { form: NoteForm; /** changes the form as it is by then */ onChange: (to: (f: NoteForm) => NoteForm) => void };

function Chip({ label, on, onPress, radio = true, name }: { label: string; on?: boolean; onPress: () => void; radio?: boolean; name?: string }) {
  const c = useTheme();
  return (
    <Bouncy accessibilityRole={radio ? 'radio' : 'button'} aria-checked={radio ? !!on : undefined} accessibilityLabel={name ?? label} onPress={onPress} scaleTo={0.96} style={[styles.chip, { borderColor: c.edge, backgroundColor: on ? c.violet : c.card }]}>
      <Text style={[styles.chipText, { color: on ? c.onViolet : c.ink }]}>{label}</Text>
    </Bouncy>
  );
}

export function TaxPlace({ form, onChange }: Props) {
  const c = useTheme();
  const [state, setState] = useState<'' | 'busy' | string>('');
  const place = form.a[SPLIT.place];
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const find = async () => {
    if (state === 'busy') return;
    setState('busy');
    const was = form.a[SPLIT.tax];
    const got = await localTax();
    if (!here.current) return; // the note was closed meanwhile
    if (typeof got === 'string') {
      setState({
        denied: "Location is off for this site, so the rate wasn't changed. You can type it from your receipt.",
        nowhere: "We only have rates for the United States. You can type the rate from your receipt.",
        failed: "Couldn't look up the rate just now. Try again, or type it from your receipt.",
      }[got]);
      return;
    }
    setState('');
    // a rate typed while we were looking wins
    onChange((f) => (f.a[SPLIT.tax] === was ? setTax(f, got.rate, got.place) : f));
  };
  const say = state === 'busy' ? 'Finding your local rate…' : state || (place === INCLUDED ? 'Tax is already in the total.' : place ? `Tax rate: ${place}. Check it against your receipt.` : '');
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={styles.chips}>
        {canLocate() ? <Chip radio={false} label="Use my location" name="Use my location for the sales tax" onPress={find} /> : null}
        <Chip radio={false} label="Tax already included" onPress={() => { setState(''); onChange((f) => setTax(f, '0', INCLUDED)); }} />
      </View>
      {say ? <Text accessibilityLiveRegion="polite" style={[styles.say, { color: c.muted }]}>{say}</Text> : null}
    </View>
  );
}

export function SplitChips({ form, onChange }: Props) {
  const c = useTheme();
  const now = splitHow(form);
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={[styles.label, { color: c.muted }]}>Split it</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Common splits" style={styles.chips}>
        {SPLITS.map(([how, label]) => <Chip key={how} label={label} on={now?.how === how} onPress={() => onChange((f) => splitBy(f, how))} />)}
      </View>
      {now?.how === 'tip' ? <Text style={[styles.say, { color: c.muted }]}>One person pays the bill and tax, the other pays the tip.</Text> : null}
    </View>
  );
}

export function PayBox({ form, onChange }: Props) {
  const c = useTheme();
  const showToast = useUI((s) => s.showToast);
  const way = payWay(form.a[SPLIT.pay]);
  const to = form.a[SPLIT.to];
  const link = way ? payLink(way.id, to) : null;
  const text = link?.startsWith('sms:');
  const copy = async () => {
    const ok = await Clipboard.setStringAsync(to.trim()).catch(() => false);
    showToast({ message: ok ? 'Copied' : "Couldn't copy. Select the text and copy it instead." });
  };
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={[styles.label, { color: c.muted }]}>Pay with</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Pay with" style={styles.chips}>
        {PAY_WAYS.map((w) => <Chip key={w.id} label={w.name} on={way?.id === w.id} onPress={() => onChange((f) => setPay(f, f.a[SPLIT.pay] === w.id ? '' : w.id))} />)}
      </View>
      {way?.field ? (<>
        <Text style={[styles.label, { color: c.muted, marginTop: 10 }]}>{way.field}</Text>
        <TextInput
          value={to} onChangeText={(v) => onChange((f) => setAbout(f, SPLIT.to, v))} accessibilityLabel={way.field} placeholder={way.hint} placeholderTextColor={c.muted}
          autoComplete="off" autoCapitalize={way.id === 'iou' ? 'sentences' : 'none'} autoCorrect={way.id === 'iou'} spellCheck={way.id === 'iou'}
          style={[styles.input, { color: c.ink, borderColor: c.edge, backgroundColor: c.card, outlineStyle: 'none' } as object]}
        />
        {to.trim() && way.id !== 'iou' ? (
          <View style={[styles.chips, { marginTop: 8 }]}>
            {link ? (
              <Text {...linkProps(link)} style={[styles.link, { borderColor: c.edge, backgroundColor: c.lime, color: c.onLime }]}>{text ? 'Open Messages' : `Open ${way.name}`} ↗</Text>
            ) : null}
            <Chip radio={false} label="Copy" name={`Copy ${way.field.toLowerCase()}`} onPress={copy} />
          </View>
        ) : null}
        {to.trim() && !link && (way.id === 'venmo' || way.id === 'paypal') ? <Text style={[styles.say, { color: c.muted }]}>{`That doesn't look like a ${way.name} username, so there's no link.`}</Text> : null}
        {way.id === 'zelle' ? <Text style={[styles.say, { color: c.muted }]}>Zelle has no profile links. Copy this and paste it in your bank&apos;s app.</Text> : null}
        {way.id === 'applepay' || way.id === 'applecash' ? <Text style={[styles.say, { color: c.muted }]}>Apple sends money between people as Apple Cash, inside Messages.</Text> : null}
      </>) : null}
    </View>
  );
}

const styles = themed({
  label: { fontFamily: font.bold, fontSize: 13, lineHeight: 18 },
  say: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: { minHeight: minTap, justifyContent: 'center', borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 13 },
  chipText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  input: { height: 46, borderWidth: stroke, borderRadius: 13, paddingHorizontal: 9, paddingVertical: 0, fontFamily: font.medium, fontSize: 16, marginTop: 4 },
  link: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, minHeight: minTap, paddingVertical: 10, paddingHorizontal: 14, borderWidth: stroke, borderRadius: radius.pill, overflow: 'hidden' },
});
