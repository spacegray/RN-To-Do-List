import { create } from 'zustand';

/** The sound check, shared by Site Themes and Mission Control (not saved). `say` is what the browser reports, not a guess. */
export const useSoundCheck = create<{ on: boolean; say: 'starting' | 'playing' | 'blocked' | 'mic' }>()(() => ({ on: false, say: 'starting' }));
