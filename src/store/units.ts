import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persisted } from './persist';
import { chooseUnit, type UnitChoice } from '../lib/units';

type UnitsState = UnitChoice & {
  /** which side the unit picker is choosing for, or null when it's closed */
  picking: 'from' | 'to' | null;
  pick: (side: 'from' | 'to', unit: string) => void;
  swap: () => void;
};

/** The unit converter's two units, and the last two used for each kind of measurement. */
export const useUnits = create<UnitsState>()(
  persist(
    (set) => ({
      from: 'mi', to: 'km', pairs: {}, picking: null,
      pick: (side, unit) => set((s) => chooseUnit(s, side, unit)),
      swap: () => set((s) => chooseUnit(s, 'from', s.to)),
    }),
    persisted('units', { version: 1, partialize: ({ from, to, pairs }) => ({ from, to, pairs }) }),
  ),
);
