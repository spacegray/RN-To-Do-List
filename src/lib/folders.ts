/* Folders for notes. A note is in one folder or in none; the name is kept as text, so more can be added later. */

export const SOCIAL = 'social';
export const STAGING = [SOCIAL, 'Social post staging'] as const;
export const FOLDERS = [['finance', 'Finance'], ['travel', 'Travel'], ['personal', 'Personal']] as const;
export type FolderId = (typeof FOLDERS)[number][0];

/** A saved folder, checked. One made by a newer version of the app is kept as it is. */
export const readFolder = (raw: unknown): string | null => (typeof raw === 'string' && raw.trim() && raw.length <= 40 ? raw : null);
export const folderName = (id: string | null | undefined): string => (id ? [STAGING, ...FOLDERS].find(([f]) => f === id)?.[1] ?? id : '');
/** How many notes are in each folder. */
export const folderCounts = (notes: { folder?: string | null }[]): Record<string, number> =>
  notes.reduce<Record<string, number>>((n, { folder }) => (folder ? { ...n, [folder]: (n[folder] ?? 0) + 1 } : n), {});
