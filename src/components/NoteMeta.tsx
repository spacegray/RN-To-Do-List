import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Bouncy } from './Bouncy';
import { Folder, PopOut, User } from './Icons';
import { useTheme } from '../theme/useTheme';
import { font, minTap, radius, stroke } from '../theme/tokens';
import { liftRoom, themed } from '../theme/styles';
import { folderName, FOLDERS } from '../lib/folders';
import { supabase } from '../lib/supabase';
import { useAuth } from '../store/auth';
import { useNotes, type Note } from '../store/notes';
import { syncNow, useSync } from '../store/sync';

/* Under a note's title: the folder it's in, whether it's saved to an account, and its pop-out window on computers. */

export function NoteMeta({ note, popOut }: { note: Note; popOut?: { on: boolean; press: () => void } }) {
  const c = useTheme();
  const [picking, setPicking] = useState(false);
  const signedIn = useAuth((s) => !!s.session);
  const saved = useSync((s) => s.sent.notes[note.id] === note.changedAt);
  const status = useSync((s) => s.status);
  const chip = (key: string, label: string, name: string, press: () => void, on = false, icon?: 'folder' | 'user' | 'window', radioRole = false) => (
    <Bouncy key={key} onPress={press} accessibilityRole={radioRole ? 'radio' : 'button'} aria-checked={radioRole ? on : undefined} accessibilityLabel={name}
      style={[styles.chip, { borderColor: c.edge, backgroundColor: on ? c.violet : c.card }]}>
      {icon === 'folder' ? <Folder size={16} color={c.ink} /> : icon === 'user' ? <User size={16} color={c.ink} /> : icon === 'window' ? <PopOut size={16} color={c.ink} /> : null}
      <Text style={[styles.text, { color: on ? c.onViolet : c.ink }]}>{label}</Text>
    </Bouncy>
  );
  const put = (folder: string | null) => { useNotes.getState().setFolder(note.id, folder); setPicking(false); };
  if (picking) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={[styles.bar, liftRoom.out, { marginBottom: 5 }]} contentContainerStyle={[styles.row, liftRoom.in]} accessibilityRole="radiogroup" accessibilityLabel="Folder">
        {FOLDERS.map(([id, name]) => chip(id, name, name, () => put(id), note.folder === id, undefined, true))}
        {chip('none', 'No folder', 'No folder', () => put(null), !note.folder, undefined, true)}
      </ScrollView>
    );
  }
  const waiting = status === 'offline' || status === 'error';
  return (
    <View style={[styles.bar, styles.row, { flexWrap: 'wrap' }]}>
      {chip('folder', folderName(note.folder) || 'Add to folder', note.folder ? `Folder: ${folderName(note.folder)}. Change` : 'Add to a folder', () => setPicking(true), false, 'folder')}
      {popOut ? chip('window', popOut.on ? 'Close pop-out' : 'Pop out', popOut.on ? 'Close the pop-out window' : 'Pop out into a small window', popOut.press, false, 'window') : null}
      {!supabase ? null
        : !signedIn ? chip('save', 'Save to account', 'Save to an account', () => useAuth.getState().openAccount(), false, 'user')
          : saved ? <Text style={[styles.say, { color: c.muted }]}>Saved to your account</Text>
            : waiting ? chip('retry', 'Not saved yet. Try again', 'Not saved to your account yet. Try again', () => { void syncNow(); })
              : <Text style={[styles.say, { color: c.muted }]}>Saving…</Text>}
    </View>
  );
}

const styles = themed({
  bar: { flexGrow: 0, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chip: { minHeight: minTap, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 13 },
  text: { fontFamily: font.bold, fontSize: 14, lineHeight: 19 },
  say: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, marginLeft: 4 },
});
