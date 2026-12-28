import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type HostInstance } from 'react-native';
import { Bouncy } from './Bouncy';
import { Arrow } from './Icons';
import { Picture } from './NotePhotos';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { arrange, movePhoto, photoName, type Photo, type Spot } from '../lib/photos';
import { canPhoto, pickPhotos, usePhotos } from '../store/photos';
import { useNotes } from '../store/notes';
import { useUI } from '../store/ui';

/*
 * Photos in an itinerary or a split bill: one at the top, one for each section, and the rest in a gallery at the end.
 * They move with their arrows, or by dragging one onto another place (with a mouse).
 */

export type Places = { note: string; photos: Photo[] | null | undefined; spots: Spot[] };
export const spotName = (s: Spot) => (s === 'top' ? 'the top' : s === 'people' ? 'the people section' : s === 'g' ? 'the gallery' : s[0] === 's' ? `place to stay ${Number(s.slice(1)) + 1}` : `day ${Number(s.slice(1)) + 1}`);

/** The photo being dragged; a drag stays within its note. */
let dragging: { note: string; id: string } | null = null;

function move({ note, spots }: Places, id: string, to: Spot) {
  // the note as it is by now, not as it was drawn
  const photos = useNotes.getState().notes.find((n) => n.id === note)?.photos;
  const before = arrange(photos, spots);
  const p = before.find((x) => x.id === id);
  if (!p || p.at === to) return;
  const traded = to !== 'g' && before.some((x) => x.at === to);
  useNotes.getState().setPhotos(note, movePhoto(photos, spots, id, to));
  useUI.getState().showToast({
    message: `Photo moved to ${spotName(to)}${traded ? ', and the two traded places' : ''}`,
    action: { label: 'Undo', run: () => {
      // only where they sit goes back: a photo added or removed since stays that way
      const was = new Map(before.map((x) => [x.id, x.at]));
      const now = useNotes.getState().notes.find((n) => n.id === note)?.photos ?? [];
      useNotes.getState().setPhotos(note, arrange(now.map((x) => ({ ...x, at: was.get(x.id) ?? x.at })), spots));
    } },
  });
}

function OnePhoto({ places, photo, index, ratio }: { places: Places; photo: Photo & { at: Spot }; index: number; ratio: number }) {
  const c = useTheme();
  const box = useRef<HostInstance>(null);
  const { note, spots } = places;
  const name = photoName(photo, index);
  const at = spots.indexOf(photo.at);
  useEffect(() => {
    if (Platform.OS !== 'web' || !box.current) return;
    const el = box.current as unknown as HTMLElement;
    el.draggable = true;
    const start = (e: DragEvent) => { dragging = { note, id: photo.id }; e.dataTransfer?.setData('text/plain', name); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; };
    const end = () => { dragging = null; };
    el.addEventListener('dragstart', start);
    el.addEventListener('dragend', end);
    return () => { el.removeEventListener('dragstart', start); el.removeEventListener('dragend', end); };
  }, [note, photo.id, name]);
  const arrow = (dir: 'up' | 'down') => {
    const to = spots[at + (dir === 'up' ? -1 : 1)];
    return (
      <Bouncy accessibilityRole="button" accessibilityLabel={to ? `Move ${name} ${dir}, to ${spotName(to)}` : `Move ${name} ${dir}`} aria-disabled={!to} disabled={!to} onPress={() => to && move(places, photo.id, to)}
        style={[styles.arrow, { borderColor: c.edge, backgroundColor: c.card, opacity: to ? 1 : 0.45 }]}><Arrow dir={dir} size={19} color={c.ink} /></Bouncy>
    );
  };
  return (
    <View style={{ width: '100%' }}>
      <View ref={box} style={[styles.photo, { aspectRatio: ratio, borderColor: c.edge, backgroundColor: c.cardAlt }, Platform.OS === 'web' && ({ cursor: 'grab' } as object)]}>
        <Pressable onPress={() => usePhotos.setState({ viewing: { note, id: photo.id } })} accessibilityRole="button" accessibilityLabel={`Enlarge photo: ${name}`} style={StyleSheet.absoluteFill}>
          <Picture photo={photo} name={name} />
        </Pressable>
        <View style={styles.arrows} pointerEvents="box-none">{arrow('up')}{arrow('down')}</View>
      </View>
      {photo.caption ? <Text numberOfLines={2} style={[styles.caption, { color: c.muted }]}>{photo.caption}</Text> : null}
    </View>
  );
}

/** Somewhere a dragged photo can be let go. */
function Drop({ places, spot, children }: { places: Places; spot: Spot; children: ReactNode }) {
  const c = useTheme();
  const box = useRef<HostInstance>(null);
  const [over, setOver] = useState(false);
  const latest = useRef(places);
  useEffect(() => { latest.current = places; });
  useEffect(() => {
    if (Platform.OS !== 'web' || !box.current) return;
    const el = box.current as unknown as HTMLElement;
    const mine = () => dragging?.note === latest.current.note;
    const on = (e: DragEvent) => { if (!mine()) return; e.preventDefault(); setOver(true); };
    const off = (e: DragEvent) => { if (!el.contains(e.relatedTarget as Node | null)) setOver(false); };
    const drop = (e: DragEvent) => { setOver(false); if (!mine()) return; e.preventDefault(); move(latest.current, dragging!.id, spot); dragging = null; };
    const quit = () => setOver(false);
    el.addEventListener('dragover', on); el.addEventListener('dragleave', off); el.addEventListener('drop', drop); window.addEventListener('dragend', quit);
    return () => { el.removeEventListener('dragover', on); el.removeEventListener('dragleave', off); el.removeEventListener('drop', drop); window.removeEventListener('dragend', quit); };
  }, [spot]);
  return <View ref={box} {...({ dataSet: { spot } } as object)} style={[styles.drop, { borderColor: over ? c.violet : 'transparent' }]}>{children}</View>;
}

function AddPhoto({ note, spot, full }: { note: string; spot: Spot; full?: boolean }) {
  const c = useTheme();
  if (!canPhoto) return null;
  const name = spot === 'g' ? 'Add photos to the gallery' : `Add a photo to ${spotName(spot)}`;
  return (
    <Bouncy accessibilityRole="button" accessibilityLabel={name} onPress={() => pickPhotos(note, spot)} scaleTo={0.98} style={[styles.add, !full && styles.slim, { borderColor: c.edge }]}>
      <Text style={[styles.addText, { color: c.ink }]}>{spot === 'g' ? '+ Add photos' : '+ Add a photo'}</Text>
    </Bouncy>
  );
}

/** A section's photo, or the button that adds one. */
export function PhotoSpot({ places, spot, ratio = 2 }: { places: Places; spot: Spot; ratio?: number }) {
  const list = arrange(places.photos, places.spots);
  const i = list.findIndex((p) => p.at === spot);
  if (i < 0 && !canPhoto) return null;
  return (
    <View style={{ marginBottom: 8 }}>
      <Drop places={places} spot={spot}>{i < 0 ? <AddPhoto note={places.note} spot={spot} /> : <OnePhoto places={places} photo={list[i]} index={i} ratio={ratio} />}</Drop>
    </View>
  );
}

/** Everything that doesn't have a section of its own. */
export function Gallery({ places, phone }: { places: Places; phone: boolean }) {
  const c = useTheme();
  const list = arrange(places.photos, places.spots);
  const extra = list.filter((p) => p.at === 'g');
  if (!extra.length && !canPhoto) return null;
  return (
    <View style={[styles.gallery, { borderColor: c.edge, backgroundColor: c.bg }]}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>Gallery</Text>
        {extra.length ? <Text style={[styles.small, { color: c.muted }]}>{extra.length === 1 ? '1 photo' : `${extra.length} photos`}</Text> : null}
      </View>
      <Drop places={places} spot="g">
        {extra.length ? (
          <View style={styles.grid}>{extra.map((p) => <View key={p.id} style={{ width: phone ? '48%' : '31.5%' }}><OnePhoto places={places} photo={p} index={list.indexOf(p)} ratio={1} /></View>)}</View>
        ) : <Text style={[styles.small, { color: c.muted, paddingVertical: 6 }]}>Each section shows one photo. Any extra ones go here.</Text>}
      </Drop>
      <View style={{ marginTop: 8 }}><AddPhoto note={places.note} spot="g" full /></View>
    </View>
  );
}

const styles = themed({
  photo: { width: '100%', borderWidth: stroke, borderRadius: 14, overflow: 'hidden' },
  arrows: { position: 'absolute', left: 7, right: 7, bottom: 7, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 },
  arrow: { width: minTap, height: minTap, borderRadius: minTap / 2, borderWidth: stroke, alignItems: 'center', justifyContent: 'center' },
  caption: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, marginTop: 5, paddingHorizontal: 2 },
  drop: { borderWidth: 3, borderRadius: 18, margin: -3 },
  add: { minHeight: minTap, borderWidth: stroke, borderStyle: 'dashed', borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  slim: { alignSelf: 'flex-start' },
  addText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  gallery: { borderWidth: stroke, borderRadius: radius.md, padding: 12, marginTop: 12, marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  title: { fontFamily: font.black, fontSize: 18, lineHeight: 24 },
  small: { fontFamily: font.bold, fontSize: 13, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
