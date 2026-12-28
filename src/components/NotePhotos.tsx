import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type HostInstance } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bouncy } from './Bouncy';
import { Close, PhotoIcon, Trash } from './Icons';
import { useTheme } from '../theme/useTheme';
import { font, minTap, PHONE, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { FRAMES, maskRatio, MAX_CAPTION, photoName, type Photo, type Spot } from '../lib/photos';
import { useEscape } from '../lib/useEscape';
import { useNotes } from '../store/notes';
import { addPhotos, canPhoto, needLinks, removePhoto, retryLink, usePhotos } from '../store/photos';

/* Photos in a note: framed and masked on the page, whole when tapped. */

/** The browser would drag the picture file itself; in a section, its frame is what moves. */
const NO_DRAG = (Platform.OS === 'web' ? { draggable: false } : {}) as object;

/** The picture, or why it isn't there. */
export function Picture({ photo, name, whole, small }: { photo: Photo; name: string; whole?: boolean; /** too little room for words */ small?: boolean }) {
  const c = useTheme();
  const link = usePhotos((s) => s.links[photo.id]);
  const [failed, setFailed] = useState<string | null>(null);
  const [late, setLate] = useState(false);
  useEffect(() => { needLinks([photo.id]); }, [photo.id]);
  useEffect(() => { if (link) return; const t = setTimeout(() => setLate(true), 8000); return () => clearTimeout(t); }, [link]);
  const broken = link ? failed === link : late;
  if (broken && small) return <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.cardAlt }]}><PhotoIcon size={24} color={c.muted} /></View>;
  if (broken) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.cardAlt }]}>
        <Text style={[styles.say, { color: c.ink }]}>{"Couldn't load this photo"}</Text>
        {whole ? (
          <Bouncy onPress={() => { setFailed(null); setLate(false); retryLink(photo.id); }} accessibilityRole="button" style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}>
            <Text style={[styles.pillText, { color: c.ink }]}>Try again</Text>
          </Bouncy>
        ) : null}
      </View>
    );
  }
  return link
    ? <Image source={{ uri: link }} accessibilityLabel={name} {...NO_DRAG} onError={() => setFailed(link)} resizeMode={whole ? 'contain' : 'cover'} style={StyleSheet.absoluteFill} />
    : <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.cardAlt }]}><ActivityIndicator color={c.muted} /></View>;
}

/** One photo in its frame. */
export function FramedPhoto({ note, photo, index, width }: { note: string; photo: Photo; index: number; width: number | '100%' }) {
  const c = useTheme();
  const name = photoName(photo, index);
  const tape = photo.frame === 'tape';
  return (
    <Pressable onPress={() => usePhotos.setState({ viewing: { note, id: photo.id } })} accessibilityRole="button" accessibilityLabel={`Enlarge photo: ${name}`}
      style={[{ width }, tape && [styles.print, { transform: [{ rotate: index % 2 ? '-1.6deg' : '2deg' }] }], Platform.OS === 'web' && ({ cursor: 'zoom-in' } as object)]}>
      <View style={[{ width: '100%', aspectRatio: maskRatio(photo), overflow: 'hidden' }, !tape && { borderRadius: photo.frame === 'round' ? radius.md : 10, borderWidth: stroke, borderColor: c.edge }]}>
        <Picture photo={photo} name={name} />
      </View>
      {photo.caption ? <Text numberOfLines={2} style={[styles.caption, { color: tape ? '#1b1b1f' : c.muted }]}>{photo.caption}</Text> : null}
      {tape ? <View pointerEvents="none" style={styles.tape} /> : null}
    </Pressable>
  );
}

/** A note's first photo on its card. It loads once the card is near the screen, so a long list stays light. */
export function PhotoThumb({ photo, size }: { photo: Photo; size: number }) {
  const c = useTheme();
  const box = useRef<HostInstance>(null);
  const [near, setNear] = useState(Platform.OS !== 'web' || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (near || !box.current) return;
    const seen = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setNear(true); }, { rootMargin: '300px' });
    seen.observe(box.current as unknown as Element);
    return () => seen.disconnect();
  }, [near]);
  return (
    // the card already says what it is and how many photos it has
    <View ref={box} aria-hidden style={[{ width: size, height: size, borderRadius: 14, borderWidth: stroke, borderColor: c.edge, overflow: 'hidden', backgroundColor: c.cardAlt }]}>
      {near ? <Picture photo={photo} name="" small /> : null}
    </View>
  );
}

/** Shown while pictures are on their way. */
export function AddingPhotos({ note }: { note: string }) {
  const c = useTheme();
  const n = usePhotos((s) => s.adding[note] ?? 0);
  if (!n) return null;
  return (
    <View style={styles.adding} accessibilityLiveRegion="polite">
      <ActivityIndicator size="small" color={c.ink} />
      <Text style={[styles.pillText, { color: c.ink }]}>{n === 1 ? 'Adding a photo…' : `Adding ${n} photos…`}</Text>
    </View>
  );
}

/** A note's photos in a row that wraps, for template sheets. */
export function PhotoRow({ note, photos }: { note: string; photos: Photo[] | null | undefined }) {
  if (!photos?.length) return null;
  return (
    <View style={styles.row}>
      {photos.map((p, i) => <FramedPhoto key={p.id} note={note} photo={p} index={i} width={p.frame === 'full' ? '100%' : 200} />)}
    </View>
  );
}

/** Pictures dropped on the page or pasted while a note is open go into it. */
export function usePhotoDrop(note: string, on: boolean) {
  useEffect(() => {
    if (!on || !canPhoto) return;
    const pictures = (d: DataTransfer | null) => [...(d?.files ?? [])].filter((f) => f.type.startsWith('image/'));
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault(); e.stopPropagation(); // otherwise the browser leaves the app to show the file
      // dropped on a section of an itinerary or a bill, it belongs to that section
      const spot = (e.target as Element | null)?.closest?.('[data-spot]')?.getAttribute('data-spot') as Spot | null | undefined;
      void addPhotos(note, pictures(e.dataTransfer), spot ?? undefined);
    };
    const paste = (e: ClipboardEvent) => {
      const files = pictures(e.clipboardData);
      // text copied from a document can bring a picture of itself along: then the text is what's wanted
      if (!files.length || e.clipboardData?.getData('text/plain')) return;
      e.preventDefault(); e.stopPropagation();
      void addPhotos(note, files);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop, true);
    window.addEventListener('paste', paste, true);
    return () => { window.removeEventListener('dragover', over); window.removeEventListener('drop', drop, true); window.removeEventListener('paste', paste, true); };
  }, [note, on]);
}

function Viewer({ note, photo, index, plain }: { note: string; photo: Photo; index: number; /** its place decides how it's framed */ plain: boolean }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const close = () => usePhotos.setState({ viewing: null });
  useEscape(close);
  const change = (patch: Partial<Photo>) => {
    const list = useNotes.getState().notes.find((n) => n.id === note)?.photos ?? [];
    useNotes.getState().setPhotos(note, list.map((p) => (p.id === photo.id ? { ...p, ...patch } : p)));
  };
  const phone = width < PHONE;
  const w = Math.min(width - 24, 940, (height - 250) * (photo.w / photo.h));
  return (
    <Animated.View entering={FadeIn.duration(160)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(12,12,16,0.86)' }]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close photo" accessibilityRole="button" />
      <ScrollView contentContainerStyle={[styles.viewer, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none" keyboardShouldPersistTaps="handled">
        <View style={{ width: Math.max(w, 120), aspectRatio: photo.w / photo.h, borderRadius: 14, overflow: 'hidden' }}>
          <Picture photo={photo} name={photoName(photo, index)} whole />
        </View>
        <View style={[styles.panel, { backgroundColor: c.card, borderColor: c.edge, width: Math.min(width - 24, 560) }]}>
          <TextInput value={photo.caption ?? ''} onChangeText={(caption) => change({ caption })} maxLength={MAX_CAPTION} placeholder="Add a caption" placeholderTextColor={c.muted}
            accessibilityLabel="Caption" returnKeyType="done" onSubmitEditing={close}
            style={[styles.input, { color: c.ink, borderColor: c.edge, backgroundColor: c.paper }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
          {plain ? null : <View style={styles.frames} accessibilityRole="radiogroup" accessibilityLabel="Frame">
            {FRAMES.map(([id, label]) => {
              const on = photo.frame === id;
              return (
                <Bouncy key={id} onPress={() => change({ frame: id })} accessibilityRole="radio" aria-checked={on} style={[styles.pill, phone && styles.third, { borderColor: c.edge, backgroundColor: on ? c.violet : c.card }]}>
                  <Text numberOfLines={1} style={[styles.pillText, { color: on ? c.onViolet : c.ink }]}>{label}</Text>
                </Bouncy>
              );
            })}
          </View>}
          <View style={styles.frames}>
            <Bouncy onPress={() => { close(); removePhoto(note, photo); }} accessibilityRole="button" accessibilityLabel="Remove photo" style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}>
              <Trash size={16} color={c.danger} /><Text style={[styles.pillText, { color: c.ink }]}>Remove</Text>
            </Bouncy>
            <View style={{ flex: 1 }} />
            <Bouncy onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={[styles.pill, { borderColor: c.edge, backgroundColor: c.lime }]}>
              <Close size={14} color={c.onLime} /><Text style={[styles.pillText, { color: c.onLime }]}>Close</Text>
            </Bouncy>
          </View>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

/** Rendered once at the app root, above the note. */
export function PhotoViewerHost() {
  const viewing = usePhotos((s) => s.viewing);
  const photos = useNotes((s) => (viewing ? s.notes.find((n) => n.id === viewing.note)?.photos : null));
  const plain = useNotes((s) => ['itinerary', 'split'].includes((viewing && s.notes.find((n) => n.id === viewing.note)?.form?.k) || ''));
  const at = photos?.findIndex((p) => p.id === viewing?.id) ?? -1;
  return viewing && photos && at >= 0 ? <Viewer key={viewing.id} note={viewing.note} photo={photos[at]} index={at} plain={plain} /> : null;
}

const styles = themed({
  center: { alignItems: 'center', justifyContent: 'center', gap: 10, padding: 8 },
  say: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, textAlign: 'center' },
  print: { backgroundColor: '#ffffff', padding: 7, paddingBottom: 9, marginTop: 8, boxShadow: '0 3px 10px rgba(0,0,0,0.22)' },
  tape: { position: 'absolute', top: -9, left: '50%', marginLeft: -34, width: 68, height: 20, backgroundColor: 'rgba(247,228,140,0.88)' },
  caption: { fontFamily: font.mono, fontSize: 12, lineHeight: 16, marginTop: 7 },
  adding: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 4, paddingTop: 6, paddingBottom: 16 },
  viewer: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  panel: { borderWidth: stroke, borderRadius: radius.lg, padding: 12, gap: 10 },
  input: { height: 46, borderWidth: stroke, borderRadius: 12, paddingHorizontal: 12, fontFamily: font.medium, fontSize: 16 },
  frames: { flexDirection: 'row', gap: 8 },
  third: { flex: 1, paddingHorizontal: 4, justifyContent: 'center' },
  pill: { minHeight: minTap, flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 15 },
  pillText: { fontFamily: font.bold, fontSize: 14, lineHeight: 19 },
});
