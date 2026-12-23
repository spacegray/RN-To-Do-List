import { Platform, Share } from 'react-native';

/** Saves a file (web), or opens the share sheet with its text (phone apps). */
export async function saveFile(name: string, type: string, data: string | Uint8Array): Promise<void> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const text = typeof data === 'string';
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type: text ? `${type};charset=utf-8` : type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // iPhones ask before downloading, so the file has to stay available for a while
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } else if (typeof data === 'string') {
    await Share.share({ title: name, message: data });
  }
}
