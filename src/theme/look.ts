import { create } from 'zustand';

/** The two styles the app can wear. Same screens, same features: only fonts, lines, corners, colors and paper differ. People start with Ledger (store/ui); this one says playful until its fonts are in, so styles are first written for Playful. */
export type Look = 'playful' | 'ledger';

/** The look on screen. App.tsx sets it once that look's fonts are loaded, and redraws everything below it. */
export const useLook = create<{ look: Look }>()(() => ({ look: 'playful' }));
export const isLedger = () => useLook.getState().look === 'ledger';
