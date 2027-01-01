import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, type TextInputInstance } from 'react-native';
import { Bouncy } from './Bouncy';
import { Bill, Close, Swap } from './Icons';
import { InviteButton } from './InviteSheet';
import { PayBox, SplitChips, TaxPlace } from './SplitBill';
import { linkProps } from './Links';
import { PhotoRow } from './NotePhotos';
import { Gallery, PhotoSpot, type Places } from './PhotoSpots';
import { splitCosts } from './SplitCosts';
import { CostConvert, CostCurrency, keepRate } from './TripCost';
import { ideasOn, TripIdeas } from './TripIdeas';
import { StayPicture, Stays } from './Stays';
import { Tick, Travelers } from './Travelers';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, line, stroke, type } from '../theme/tokens';
import { liftRoom, themed } from '../theme/styles';
import {
  addDay, addLine, costsOf, moneyIn, otherPrice, parseAmount, fillFromPage, EMAIL, flipSplit, insertDay, insertLine, isBad, lineCount, seenOf, setNoSum, tripTotal, linkOf, linkTooLong, MAX_LINES, MAX_SAY, PLAN, removeDay, removeLine, setAbout, setCell, setNotes, setSay, TEMPLATES, totals, type Column, type NoteForm, type Totals,
} from '../lib/noteForm';
import { cleanLink, siteName } from '../lib/links';
import { arrange, photosWith, photosWithout, type Photo, type Spot } from '../lib/photos';
import { useNotes } from '../store/notes';
import { nameInLink } from '../lib/stays';
import { readTime, suggestTimes } from '../lib/times';
import { noDetails, readLink } from '../store/stays';
import { useUI } from '../store/ui';

/* The page of a note made from a template: labeled boxes, with the totals worked out as you type (see lib/noteForm). */

const web = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

function TotalsBox({ t }: { t: Totals }) {
  const c = useTheme();
  const on = t.over ? c.onSoft : c.onLime;
  return (
    <View style={[styles.totals, { borderColor: c.edge, backgroundColor: t.over ? c.soft : c.lime }]}>
      <Text style={[styles.label, { color: on }]}>{t.label}</Text>
      {t.value ? <Text style={[styles.big, { color: on }]} numberOfLines={1} adjustsFontSizeToFit>{t.value}</Text> : null}
      {t.bar != null ? (
        <View style={[styles.bar, { borderColor: on, backgroundColor: c.card }]}><View style={{ width: `${t.bar * 100}%`, height: '100%', backgroundColor: c.violet }} /></View>
      ) : null}
      {t.pairs.map(([name, amount], i) => (
        <View key={i} style={[styles.pair, i === t.line && { borderTopWidth: line(), borderColor: on, marginTop: 8, paddingTop: 8 }]}>
          <Text style={[styles.pairText, { color: on, flex: 1 }]} numberOfLines={2}>{name}</Text>
          <Text style={[styles.pairText, { color: on, fontFamily: font.black }]}>{amount}</Text>
        </View>
      ))}
      {t.hint ? <Text style={[styles.label, { color: on, marginTop: 6 }]}>{t.hint}</Text> : null}
    </View>
  );
}

export function NoteFormBody({ note, title, folder, form, photos, locked, onChange, phone, beside }: {
  note: string; title: string; folder: string | null; photos: Photo[] | null | undefined; /** a locked note has no photos */ locked: boolean;
  form: NoteForm; onChange: (f: NoteForm) => void; phone: boolean; /** room for the totals beside the boxes */ beside: boolean;
}) {
  const c = useTheme();
  const t = TEMPLATES[form.k];
  const showToast = useUI((s) => s.showToast);
  const sums = totals(form);
  const trip = form.k === 'itinerary';
  // the smallest phones: a bill's name gets a row of its own
  const tight = useWindowDimensions().width < 360 && form.k === 'home';
  const full = lineCount(form) >= MAX_LINES;
  const bad = [form.a.some((v, i) => t.about[i].money && isBad(v)), form.g.some((rows) => rows.some((r) => r.some((v, i) => t.cols[i].money && isBad(v))))].some(Boolean);
  // the boxes every line has; a plan's cost and link, and a friend's email, come under them
  const cols = t.cols.filter((x) => !x.hidden);

  // Undo happens later, so it works on the boxes as they are by then
  const latest = useRef(form);
  useEffect(() => { latest.current = form; }, [form]);

  const split = form.k === 'split';
  // kept at once, so a second change right after the first builds on it instead of undoing it
  const change = (to: (f: NoteForm) => NoteForm) => { latest.current = to(latest.current); onChange(latest.current); };

  // an itinerary and a bill have places for photos; the other sheets show them in a row
  const spots: Spot[] = trip ? ['top', ...(form.stay ?? []).map((_, n): Spot => `s${n}`), ...form.g.map((_, g): Spot => `d${g}`), 'g'] : ['top', 'people', 'g'];
  const places: Places | null = (trip || split) && !locked ? { note, photos, spots } : null;
  const photosNow = () => useNotes.getState().notes.find((n) => n.id === note)?.photos ?? [];

  // which plans show an empty cost or link box, asked for with "+ Cost" or "+ Link"
  const [asked, setAsked] = useState<string[]>([]);
  const [converting, setConverting] = useState<string | null>(null);
  const [ideasFor, setIdeasFor] = useState<number | null>(null);

  // a place to stay and a note to the group, asked for the same way
  const [staying, setStaying] = useState(false);
  const [telling, setTelling] = useState(false);

  // reading the page behind a plan's link: once by itself, and again when asked
  const [reading, setReading] = useState<string | null>(null);
  const tried = useRef(new Set<string>());
  const readPage = async (typed: string, again = false) => {
    const link = linkOf(typed);
    if (!link || reading || (seenOf(latest.current, link) && !again) || (tried.current.has(link) && !again)) return;
    tried.current.add(link);
    setReading(link);
    const got = await readLink(link).catch(() => null);
    setReading(null);
    if (got) {
      const { price: p } = got;
      change((f) => fillFromPage(f, { l: link, n: got.name, i: got.image, a: got.address, ...(p ? { c: p.amount, u: p.currency, w: p.label } : null) }));
      if (p) void keepRate(change, p.currency);
    } else {
      // a page that refuses still has its name in its address
      const name = nameInLink(link);
      if (name) change((f) => ({ ...f, g: f.g.map((rows) => rows.map((r) => (linkOf(r[PLAN.link]) === link && !r[PLAN.plan].trim() ? r.map((v, i) => (i === PLAN.plan ? name : v)) : r))) }));
      if (again) showToast({ message: noDetails() });
    }
  };

  const boxes = useRef(new Map<string, TextInputInstance>());
  const [goTo, setGoTo] = useState<string | null>(null);
  useEffect(() => { if (goTo) boxes.current.get(goTo)?.focus(); }, [goTo]);
  const first = t.cols.findIndex((x) => !x.check);

  /** Return goes to the next box, and starts a new line after the last one. */
  const next = (g: number, r: number, col: number) => {
    const rows = form.g[g];
    // a cost, a link or an email is the end of its line
    if (col >= cols.length) col = cols.length - 1;
    const key = col + 1 < cols.length ? `${g}.${r}.${col + 1}` : `${g}.${r + 1}.${first}`;
    if (col + 1 < cols.length || r + 1 < rows.length) { boxes.current.get(key)?.focus(); return; }
    if (full || !rows[r].some((v, i) => !t.cols[i].check && v.trim())) return;
    onChange(addLine(form, g));
    setGoTo(key);
  };
  const add = (g: number) => { onChange(addLine(form, g)); setGoTo(`${g}.${form.g[g].length}.${first}`); };
  const drop = (g: number, r: number) => {
    const row = form.g[g][r];
    onChange(removeLine(form, g, r));
    setGoTo(null);
    setAsked([]);
    if (row.some((v) => v.trim())) showToast({ message: 'Line removed', action: { label: 'Undo', run: () => onChange(insertLine(latest.current, g, r, row)) } });
  };
  const dropDay = (g: number) => {
    const rows = form.g[g];
    const had = places ? arrange(photos, spots).find((p) => p.at === `d${g}`)?.id : undefined;
    onChange(removeDay(form, g));
    if (photos?.length) useNotes.getState().setPhotos(note, photosWithout(arrange(photos, spots), 'd', g));
    setGoTo(null);
    setAsked([]);
    if (had || rows.some((r) => r.some((v) => v.trim()))) showToast({ message: `Day ${g + 1} removed`, action: { label: 'Undo', run: () => {
      const back = insertDay(latest.current, g, rows);
      if (back === latest.current) return;
      onChange(back);
      if (photosNow().length) useNotes.getState().setPhotos(note, photosWith(photosNow(), 'd', g, had));
    } } });
  };

  // the time box being typed in, and which of its suggestions the arrow keys are on
  const [timeAt, setTimeAt] = useState<string | null>(null);
  const [pick, setPick] = useState(-1);
  const inLine = (g: number, r: number) => timeAt === `${g}.${r}.0`;
  const timesFor = (g: number, r: number) => {
    const before = form.g[g].slice(0, r).map((row) => readTime(row[0])).filter((t): t is number => t !== null);
    return suggestTimes(form.g[g][r][0], before.length ? before[before.length - 1] : null);
  };
  const setTime = (g: number, r: number, time: string) => {
    onChange(setCell(form, g, r, 0, time));
    setPick(-1);
    boxes.current.get(`${g}.${r}.1`)?.focus();
  };

  const size = (col: Column) => {
    if (col.check) return { width: phone ? 32 : 40 };
    if (col.money) return { width: phone ? (form.k === 'split' ? 104 : 76) : 120 };
    if (col.label === 'Time') return { width: phone ? 92 : 120 };
    if (col.label === 'Date' || col.label === 'Due') return { width: phone ? 78 : 110 };
    return { flex: 1, minWidth: 0 };
  };
  /** A box that isn't in the row itself: a plan's cost or link, a friend's email. */
  const under = (g: number, r: number, i: number, hint: string) => {
    const col = t.cols[i];
    const v = form.g[g][r][i];
    const wrong = !!col.money && isBad(v);
    const key = `${g}.${r}.${i}`;
    const plain = i === EMAIL && split;
    return (
      <TextInput
        ref={(n) => { if (n) boxes.current.set(key, n); else boxes.current.delete(key); }}
        value={v}
        onChangeText={(raw) => { const x = trip && i === PLAN.link ? cleanLink(raw) : raw; if (trip && i === PLAN.link && linkTooLong(x)) { showToast({ message: "That link is too long to keep. Try the site's Share button for a shorter one." }); return; } onChange(setCell(form, g, r, i, x)); }}
        onSubmitEditing={() => next(g, r, i)}
        onBlur={trip && i === PLAN.link ? () => { void readPage(v); } : undefined}
        submitBehavior="submit" returnKeyType="next" autoComplete="off" autoCapitalize={col.money ? undefined : 'none'} autoCorrect={false} spellCheck={false}
        inputMode={col.money ? 'decimal' : plain ? 'email' : 'url'}
        placeholder={hint} placeholderTextColor={c.muted} accessibilityLabel={`${col.label}, ${where(g, r)}`} aria-invalid={wrong}
        style={[styles.input, styles.slim, col.money ? [styles.amount, { width: 104 }] : { flex: 1, minWidth: 0 }, { color: c.ink, borderColor: wrong ? c.danger : c.edge, backgroundColor: c.card }, web]}
      />
    );
  };
  /** A plan's cost and link: small words until there's something to show. */
  const extras = (g: number, r: number) => {
    const shown = (i: number) => !!form.g[g][r][i] || asked.includes(`${g}.${r}.${i}`);
    const ask = (i: number, label: string, name: string) => (
      <Pressable accessibilityRole="button" accessibilityLabel={`${name} to ${where(g, r)}`} onPress={() => { setAsked((s) => [...s, `${g}.${r}.${i}`]); setGoTo(`${g}.${r}.${i}`); }} style={styles.ask}><View style={[styles.chip, { borderColor: c.edge, backgroundColor: c.card }]}><Text style={[styles.addText, { color: c.ink }]}>{label}</Text></View></Pressable>
    );
    const link = linkOf(form.g[g][r][PLAN.link]);
    const cost = shown(PLAN.cost);
    const url = shown(PLAN.link);
    const page = link ? seenOf(form, link) : undefined;
    const counts = !form.g[g][r][PLAN.out];
    const open = converting === `${g}.${r}`;
    const name = form.g[g][r][PLAN.plan].trim() || where(g, r);
    return (
      <View style={styles.extras}>
        {cost ? <View style={[styles.extra, { flexWrap: 'wrap', maxWidth: '100%' }]}><CostCurrency form={form} g={g} r={r} name={name} change={change} />{under(g, r, PLAN.cost, '0')}{form.g[g][r][PLAN.cost].trim() ? <Pressable accessibilityRole="button" aria-expanded={open} accessibilityLabel={`Convert ${name}`} onPress={() => setConverting(open ? null : `${g}.${r}`)} style={styles.ask}><Text style={[styles.askText, { color: c.ink }]}>{open ? 'Close' : 'Convert'}</Text></Pressable> : null}{form.nosum ? null : <Tick on={counts} label="In total" name={`Count ${form.g[g][r][PLAN.plan].trim() || where(g, r)} in the total`} onPress={() => onChange(setCell(form, g, r, PLAN.out, counts ? 'x' : ''))} />}</View> : null}
        {cost && open ? <CostConvert key={`${g}.${r}`} form={form} g={g} r={r} name={name} change={change} /> : null}
        {url ? (
          <View style={[styles.extra, { flexGrow: 1, flexBasis: 200 }]}>
            {under(g, r, PLAN.link, 'Paste a link')}
            {link && !page ? <Text {...linkProps(link)} accessibilityLabel={`Open ${siteName(link)}`} style={[styles.open, { color: c.onLime, borderColor: c.edge, backgroundColor: c.lime }]}>Open ↗</Text> : null}
          </View>
        ) : null}
        {link && !page ? <Pressable accessibilityRole="button" onPress={() => { void readPage(link, true); }} style={styles.ask}><Text style={[styles.askText, { color: c.ink }]}>{reading === link ? 'Reading the page…' : 'Get details from link'}</Text></Pressable> : null}
        {link && page ? (
          <View style={[styles.page, { borderColor: c.edge, backgroundColor: c.card }]}>
            <StayPicture key={page.i} url={page.i} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={2} style={[styles.addText, { color: c.ink }]}>{page.n}</Text>
              {page.a && page.a !== form.g[g][r][PLAN.note].trim() ? <Text style={[styles.pageText, { color: c.muted }]}>{page.a}</Text> : null}
              {page.c ? <Text style={[styles.pageText, { color: c.ink }]}>{`${moneyIn(Math.round((parseAmount(page.c) ?? 0) * 100), page.u!)}${page.w ? `, ${page.w[0].toLowerCase()}${page.w.slice(1)}` : ''}`}</Text> : null}
              <View style={styles.pageLinks}>
                <Text {...linkProps(link)} accessibilityLabel={`Open ${page.n} on ${siteName(link)}`} style={[styles.askText, { color: c.ink, paddingVertical: 11 }]}>{siteName(link)} ↗</Text>
                {page.c && otherPrice(form.g[g][r], page) ? <Text accessibilityRole="button" onPress={() => { change((f) => setCell(setCell(f, g, r, PLAN.cost, page.c!), g, r, PLAN.cur, page.u === 'USD' ? '' : page.u!)); void keepRate(change, page.u!); }} style={[styles.askText, { color: c.ink, paddingVertical: 11 }]}>Use this price</Text> : null}
                {page.c || page.a ? null : <Text accessibilityRole="button" onPress={() => { void readPage(link, true); }} style={[styles.askText, { color: c.ink, paddingVertical: 11 }]}>{reading === link ? 'Reading the page…' : 'Look for address and price'}</Text>}
              </View>
            </View>
          </View>
        ) : null}
        {cost && url ? null : <View style={styles.extra}>{cost ? null : ask(PLAN.cost, '+ Cost', 'Add a cost')}{url ? null : ask(PLAN.link, '+ Link', 'Add a link')}</View>}
      </View>
    );
  };
  const where = (g: number, r: number) => (trip ? `day ${g + 1}, line ${r + 1}` : `line ${r + 1}`);
  const cell = (col: Column, g: number, r: number, i: number) => {
    const v = form.g[g][r][i];
    if (col.check) return (
      <Pressable key={i} accessibilityRole="checkbox" aria-checked={!!v} accessibilityLabel={`Paid: ${form.g[g][r][1].trim() || `line ${r + 1}`}`} onPress={() => onChange(setCell(form, g, r, i, v ? '' : 'x'))} style={[styles.checkHit, size(col)]}>
        <View style={[styles.tick, { borderColor: c.edge, backgroundColor: v ? c.violet : c.card }]}>{v ? <Text style={[styles.tickText, { color: c.onViolet }]}>✓</Text> : null}</View>
      </Pressable>
    );
    const wrong = !!col.money && isBad(v);
    const key = `${g}.${r}.${i}`;
    const isTime = trip && i === 0;
    const times = isTime && timeAt === key ? timesFor(g, r) : [];
    const box = (
      <TextInput
        key={i}
        ref={(n) => { if (n) boxes.current.set(key, n); else boxes.current.delete(key); }}
        value={v}
        onChangeText={(x) => { setPick(-1); onChange(setCell(form, g, r, i, x)); }}
        onSubmitEditing={() => (times[pick] ? setTime(g, r, times[pick]) : next(g, r, i))}
        onFocus={isTime ? () => { setPick(-1); setTimeAt(key); } : undefined}
        onBlur={isTime ? () => setTimeAt((k) => (k === key ? null : k)) : undefined}
        onKeyPress={isTime ? (e) => {
          const k = e.nativeEvent.key;
          if (!times.length || (k !== 'ArrowDown' && k !== 'ArrowUp')) return;
          e.preventDefault();
          setPick((p) => (k === 'ArrowDown' ? (p + 1) % times.length : p <= 0 ? times.length - 1 : p - 1));
        } : undefined}
        submitBehavior="submit"
        returnKeyType="next"
        inputMode={col.money ? 'decimal' : 'text'}
        autoComplete="off"
        placeholder={col.money ? '0' : col.hint ?? col.label}
        placeholderTextColor={c.muted}
        accessibilityLabel={`${col.label}, ${where(g, r)}`}
        aria-invalid={wrong}
        style={[styles.input, isTime ? { width: '100%' } : size(col), { color: c.ink, borderColor: wrong ? c.danger : c.edge, backgroundColor: c.card }, col.money && styles.amount, web]}
      />
    );
    if (!isTime) return box;
    return (
      <View key={i} style={[size(col), { zIndex: 5 }]}>
        {box}
        {times.length ? (
          // pressing a suggestion must not take the cursor out of the box first, or the list would be gone before the tap lands
          <View accessibilityRole="menu" accessibilityLabel="Suggested times" style={[styles.times, { borderColor: c.edge, backgroundColor: c.card }]} {...(Platform.OS === 'web' ? { onMouseDown: (e: { preventDefault(): void }) => e.preventDefault() } : null)}>
            {times.map((time, n) => (
              <Pressable key={time} onPress={() => setTime(g, r, time)} accessibilityRole="menuitem" accessibilityLabel={time} tabIndex={-1} style={[styles.time, n === pick && { backgroundColor: c.lime }]}>
                <Text numberOfLines={1} style={[styles.timeText, { color: n === pick ? c.onLime : c.ink }]}>{time}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {isTime && timeAt === key ? <Text accessibilityLiveRegion="polite" style={styles.unseen}>{times[pick] ?? (times.length ? `${times.length} suggested times. Use the arrow keys.` : '')}</Text> : null}
      </View>
    );
  };
  const remove = (g: number, r: number) => (
    <Pressable onPress={() => drop(g, r)} accessibilityRole="button" accessibilityLabel={`Remove ${where(g, r)}`} style={styles.x}><Close size={13} color={c.muted} /></Pressable>
  );
  const dashed = (label: string, run: () => void, name = label) => (
    <Bouncy accessibilityRole="button" accessibilityLabel={name} onPress={run} scaleTo={0.98} style={[styles.add, { borderColor: c.edge }]}><Text style={[styles.addText, { color: c.ink }]}>{label}</Text></Bouncy>
  );

  const about = (<>
    <View style={[styles.about, split && { flexWrap: 'wrap', marginBottom: 6 }]}>
      {t.about.map((b, i) => {
        if (b.hidden) return null;
        const wrong = !!b.money && isBad(form.a[i]);
        return (
          <View key={b.label} style={split && i === 0 ? { width: '100%' } : { flex: 1, minWidth: 0 }}>
            <Text style={[styles.label, { color: c.muted }]}>{b.label}</Text>
            <TextInput
              value={form.a[i]} onChangeText={(x) => onChange(setAbout(form, i, x))} inputMode={b.money ? 'decimal' : 'text'} autoComplete="off" accessibilityLabel={b.label} aria-invalid={wrong}
              placeholder={b.money ? '0' : ''} placeholderTextColor={c.muted}
              style={[styles.input, { marginTop: 4, color: c.ink, borderColor: wrong ? c.danger : c.edge, backgroundColor: c.card }, web]}
            />
          </View>
        );
      })}
    </View>
    {split ? <TaxPlace form={form} onChange={change} /> : null}
  </>);
  const lines = (g: number): ReactNode => form.g[g].map((_, r) => (trip ? (
    <View key={r} style={{ marginBottom: 10, zIndex: inLine(g, r) ? 5 : 0 }}>
      <View style={[styles.line, { zIndex: 5 }]}>{cell(t.cols[0], g, r, 0)}{cell(t.cols[1], g, r, 1)}{remove(g, r)}</View>
      <View style={[styles.line, { marginBottom: 0 }]}><View style={size(t.cols[0])} />{cell(t.cols[2], g, r, 2)}<View style={styles.x} /></View>
      <View style={[styles.line, { marginBottom: 0, marginTop: 5 }]}>{phone ? null : <View style={size(t.cols[0])} />}{extras(g, r)}<View style={styles.x} /></View>
    </View>
  ) : tight ? (
    <View key={r} style={{ marginBottom: 6 }}>
      <View style={styles.line}>{cell(t.cols[0], g, r, 0)}{cell(t.cols[1], g, r, 1)}{remove(g, r)}</View>
      <View style={[styles.line, { marginBottom: 0 }]}><View style={size(t.cols[0])} />{cell(t.cols[2], g, r, 2)}<View style={{ flex: 1 }} />{cell(t.cols[3], g, r, 3)}<View style={styles.x} /></View>
    </View>
  ) : (
    <View key={r} style={split ? { marginBottom: 6 } : null}>
      <View style={[styles.line, split && { marginBottom: 5 }]}>{cols.map((col, i) => cell(col, g, r, i))}{remove(g, r)}</View>
      {/* the first person is you */}
      {split && r > 0 ? <View style={[styles.line, { marginBottom: 0 }]}>{under(g, r, EMAIL, 'Email (optional)')}<View style={styles.x} /></View> : null}
    </View>
  )));
  const costs = costsOf(form);
  const picked = costs.filter((x) => x.on).length;
  const goSplit = () => splitCosts({ note, title, folder, form });
  const people = form.who && form.who.m !== 'me';
  const table = trip ? (<>
    {form.g.map((rows, g) => (
      <View key={g} style={[styles.day, { borderColor: c.edge, backgroundColor: c.bg, zIndex: timeAt?.startsWith(`${g}.`) ? 5 : 0 }]}>
        <View style={styles.dayHead}>
          <Text accessibilityRole="header" style={[styles.dayTitle, { color: c.ink }]}>Day {g + 1}</Text>
          {form.g.length > 1 ? <Pressable accessibilityRole="button" accessibilityLabel={`Remove day ${g + 1}`} onPress={() => dropDay(g)} style={styles.dayX}><Text style={[styles.label, { color: c.muted }]}>Remove</Text></Pressable> : null}
        </View>
        {places ? <PhotoSpot places={places} spot={`d${g}`} /> : null}
        {lines(g)}
        {full ? null : dashed('+ Add a plan', () => add(g), `Add a plan to day ${g + 1}`)}
        {full || !ideasOn ? null : ideasFor === g ? <TripIdeas form={form} day={g} change={change} onClose={() => setIdeasFor(null)} /> : <View style={{ marginTop: 8 }}>{dashed('Plan for me', () => setIdeasFor(g), `Plan for me, day ${g + 1}`)}</View>}
      </View>
    ))}
    {full ? null : dashed('+ Add a day', () => { onChange(addDay(form)); setGoTo(`${form.g.length}.0.0`); })}
    {costs.length ? (
      <View style={[styles.costs, { borderColor: c.edge, backgroundColor: c.card }]}>
        <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 130 }}>
          {form.nosum ? <Text style={[styles.label, { color: c.muted }]}>The trip total is hidden</Text> : (<>
            <Text style={[styles.label, { color: c.muted }]}>{picked < costs.length ? `Trip total, ${picked} of ${costs.length} costs` : 'Trip total'}</Text>
            <Text style={[styles.dayTitle, { color: c.ink }]}>{tripTotal(form) || '$0'}</Text>
          </>)}
          <Pressable accessibilityRole="button" onPress={() => change((f) => setNoSum(f, !f.nosum))} style={styles.ask}><Text style={[styles.askText, { color: c.ink }]}>{form.nosum ? 'Show the total' : 'Hide the total'}</Text></Pressable>
        </View>
        <Bouncy accessibilityRole="button" onPress={goSplit} style={[styles.pill, { borderColor: c.edge, backgroundColor: c.lime }]}><Text style={[styles.addText, { color: c.onLime }]}>{picked && picked < costs.length ? (picked === 1 ? 'Split this cost' : `Split these ${picked}`) : 'Split these costs'}</Text></Bouncy>
      </View>
    ) : null}
  </>) : (<>
    {split ? <SplitChips form={form} onChange={change} /> : null}
    {tight ? null : <View style={[styles.line, { marginBottom: 2 }]}>
      {cols.map((col) => <Text key={col.label} numberOfLines={1} style={[styles.label, size(col), { color: c.muted }, col.money && { textAlign: 'right', paddingRight: 4 }]}>{col.label}</Text>)}
      {split && form.g[0].length > 1 ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Swap their items" onPress={() => { setGoTo(null); change(flipSplit); }} style={styles.swap}><View style={[styles.swapDot, { borderColor: c.edge, backgroundColor: c.card }]}><Swap size={15} color={c.ink} /></View></Pressable>
      ) : <View style={{ width: 28 }} />}
    </View>}
    {lines(0)}
    {full ? null : dashed(`+ Add ${t.line}`, () => add(0))}
    {split && places ? <View style={{ marginTop: 10 }}><PhotoSpot places={places} spot="people" /></View> : null}
    {split ? <PayBox form={form} onChange={change} /> : null}
  </>);
  const quiet = (label: string, run: () => void) => <Pressable accessibilityRole="button" onPress={run} style={styles.ask}><Text style={[styles.askText, { color: c.ink }]}>{label}</Text></Pressable>;
  const say = !!form.say || telling;
  const hostNote = say ? (
    <View style={[styles.say, { borderColor: c.edge, backgroundColor: c.soft }]}>
      <Text style={[styles.label, { color: c.onSoft }]}>Note to the group</Text>
      <TextInput
        ref={(n) => { if (n) boxes.current.set('say', n); else boxes.current.delete('say'); }}
        value={form.say ?? ''} onChangeText={(x) => change((f) => setSay(f, x))} onBlur={() => { if (!form.say?.trim()) { setTelling(false); setGoTo(null); } }} maxLength={MAX_SAY} multiline accessibilityLabel="Note to the group"
        placeholder="Where to meet, what to bring, what's covered" placeholderTextColor={c.muted}
        style={[styles.input, styles.notes, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, web]}
      />
    </View>
  ) : null;
  const offers = say && (staying || form.stay?.length) ? null : (
    <View style={styles.offers}>
      {staying || form.stay?.length ? null : quiet('+ Place to stay', () => setStaying(true))}
      {say ? null : quiet('+ Note to the group', () => { setTelling(true); setGoTo('say'); })}
    </View>
  );
  const notes = (
    <View style={{ marginTop: 10 }}>
      <Text style={[styles.label, { color: c.muted }]}>Notes</Text>
      <TextInput
        value={form.notes} onChangeText={(x) => onChange(setNotes(form, x))} multiline accessibilityLabel="Notes" placeholder="Anything else to remember" placeholderTextColor={c.muted}
        style={[styles.input, styles.notes, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }, web]}
      />
    </View>
  );
  const warnings = (<>
    {bad ? <Text accessibilityLiveRegion="polite" style={[styles.label, { color: c.danger, marginBottom: 8 }]}>{"Amounts outlined in red aren't numbers, so they aren't counted."}</Text> : null}
    {full ? <Text style={[styles.label, { color: c.muted, marginVertical: 8 }]}>{`That's the most a note can hold: ${MAX_LINES} lines.`}</Text> : null}
  </>);

  return (
    <ScrollView style={[{ flex: 1 }, liftRoom.out]} contentContainerStyle={[liftRoom.in, { paddingBottom: 24 }]} keyboardShouldPersistTaps="handled">
      {places ? <PhotoSpot places={places} spot="top" ratio={trip ? (phone ? 1.6 : 2.4) : 2} /> : locked ? null : <PhotoRow note={note} photos={photos} />}
      {beside && sums ? (
        <View style={styles.beside}>
          <View style={{ flex: 1, minWidth: 0 }}>{about}{warnings}{table}{places ? <Gallery places={places} phone={phone} /> : null}</View>
          <View style={{ width: 260 }}><TotalsBox t={sums} />{split && !locked ? <InviteButton note={note} form={form} /> : null}{notes}</View>
        </View>
      ) : <>{about}{sums ? <TotalsBox t={sums} /> : null}{trip ? <>{hostNote}<Travelers form={form} onChange={change} /><Stays form={form} onChange={change} places={places} open={staying} onClose={() => setStaying(false)} />{offers}</> : null}
        {(trip || split) && !locked ? <InviteButton note={note} form={form} /> : null}
        {/* money comes up only once there's a cost to split */}
        {trip && people && costs.length ? (
          <Pressable accessibilityRole="button" onPress={goSplit} style={styles.toBill}><Bill size={18} color={c.ink} /><Text style={[styles.askText, { color: c.ink }]}>Split trip costs</Text></Pressable>
        ) : null}
        {warnings}{table}{places ? <Gallery places={places} phone={phone} /> : null}{notes}</>}
    </ScrollView>
  );
}

const styles = themed({
  about: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  beside: { flexDirection: 'row', gap: 28 },
  label: { fontFamily: font.bold, fontSize: 13, lineHeight: 18 },
  // 16px or more, or iPhones zoom the page when a box is tapped
  input: { height: 46, borderWidth: stroke, borderRadius: 13, paddingHorizontal: 9, paddingVertical: 0, fontFamily: font.medium, fontSize: 16 },
  times: { position: 'absolute', top: 49, left: 0, minWidth: '100%', borderWidth: stroke, borderRadius: 13, overflow: 'hidden', boxShadow: '0 6px 18px rgba(0,0,0,0.18)' },
  time: { minHeight: minTap, justifyContent: 'center', paddingHorizontal: 9 },
  timeText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  unseen: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  chip: { minHeight: 34, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center', paddingHorizontal: 13 },
  page: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: stroke, borderRadius: radius.md, padding: 8 },
  pageText: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, marginTop: 2 },
  pageLinks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18 },
  slim: { height: minTap, fontSize: 16 },
  extras: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 5 },
  extra: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  ask: { minHeight: minTap, justifyContent: 'center', paddingRight: 12 },
  askText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, textDecorationLine: 'underline' },
  open: { fontFamily: font.bold, fontSize: 14, lineHeight: 19, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 10, overflow: 'hidden' },
  offers: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, marginTop: -6, marginBottom: 6 },
  say: { borderWidth: stroke, borderRadius: radius.md, padding: 12, marginBottom: 12 },
  toBill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: minTap, marginTop: -6, marginBottom: 8, paddingRight: 12 },
  costs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, borderWidth: stroke, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, marginTop: 12 },
  pill: { minHeight: minTap, borderWidth: stroke, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  amount: { textAlign: 'right', fontFamily: font.mono },
  notes: { height: 104, paddingTop: 11, paddingBottom: 11, lineHeight: 22, marginTop: 4, textAlignVertical: 'top' },
  totals: { borderWidth: stroke, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 14 },
  big: { fontFamily: font.black, fontSize: 32, lineHeight: 38, letterSpacing: -0.5 },
  bar: { height: 13, borderWidth: stroke, borderRadius: 9, overflow: 'hidden', marginTop: 6, marginBottom: 4 },
  pair: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  pairText: { fontFamily: font.bold, fontSize: 16, lineHeight: 22 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 },
  checkHit: { height: 46, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 26, height: 26, borderWidth: stroke, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  tickText: { fontFamily: font.black, fontSize: 16, lineHeight: 20 },
  swap: { width: 32, height: 44, marginLeft: -4, alignItems: 'center', justifyContent: 'center' },
  swapDot: { width: 30, height: 30, borderWidth: stroke, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  x: { width: 28, height: 44, alignItems: 'center', justifyContent: 'center' },
  add: { minHeight: minTap, borderWidth: stroke, borderStyle: 'dashed', borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  addText: { ...type.small, fontFamily: font.bold, fontSize: 15 },
  day: { borderWidth: stroke, borderRadius: radius.md, padding: 12, marginBottom: 12 },
  dayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32, marginBottom: 4 },
  dayTitle: { fontFamily: font.black, fontSize: 18, lineHeight: 24 },
  dayX: { minHeight: minTap, justifyContent: 'center', paddingHorizontal: 6, marginVertical: -6 },
});
