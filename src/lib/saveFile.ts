import { Platform, Share } from 'react-native';
import { isAppleTouch } from './appleTouch';

/** What happened: downloaded, handed to the share sheet, closed without saving, or waiting for one more tap (then call `again`). */
export type Saved = { how: 'saved' | 'shared' | 'cancelled' } | { how: 'tap'; again: () => Promise<Saved> };

/** Whether Save opens the share sheet here. */
export const savesByShare = () => Platform.OS === 'web' && isAppleTouch() && typeof navigator.canShare === 'function';

async function share(file: File): Promise<Saved> {
  try {
    await navigator.share({ files: [file] });
    return { how: 'shared' };
  } catch (e) {
    const why = (e as { name?: string }).name;
    if (why === 'AbortError') return { how: 'cancelled' };
    // Safari only opens the sheet right after a tap; making the file can take longer than that
    if (why === 'NotAllowedError') return { how: 'tap', again: () => share(file) };
    throw e;
  }
}

/** Saves a file (web), or opens the share sheet with its text (phone apps). */
export async function saveFile(name: string, type: string, data: string | Uint8Array): Promise<Saved> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const full = typeof data === 'string' ? `${type};charset=utf-8` : type;
    if (savesByShare()) {
      const file = new File([data as BlobPart], name, { type });
      if (navigator.canShare({ files: [file] })) return share(file);
    }
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type: full }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // some phones ask before downloading, so the file has to stay available for a while
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } else if (typeof data === 'string') {
    await Share.share({ title: name, message: data });
  }
  return { how: 'saved' };
}
