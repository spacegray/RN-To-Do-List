import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persisted } from './persist';
import { US_AVERAGE } from '../lib/salesTax';
import { CURRENCIES, RATES_URL, parseRates, type Rates } from '../lib/currency';

const FRESH_FOR = 6 * 3600000; // the service publishes daily; a few checks a day is plenty
const TIMEOUT = 10000;

export type CalcMode = 'calc' | 'money' | 'units';

/** The sales tax last used for a price: the US average until the person changes it. `place` is empty for a typed rate. */
export const startTax = { rate: String(US_AVERAGE), place: 'US average' };

type RatesState = {
  rates: Rates | null;
  fetchedAt: number;
  from: string;
  to: string;
  /** recently picked, newest first, for the top of the picker */
  recent: string[];
  /** what the calculator is showing */
  mode: CalcMode;
  status: 'idle' | 'loading' | 'failed';
  /** which side the currency picker is choosing for, or null when it's closed */
  picking: 'from' | 'to' | null;
  tax: { rate: string; place: string };
  setMode: (mode: CalcMode) => void;
  pick: (side: 'from' | 'to', code: string) => void;
  swap: () => void;
  /** gets new rates when the saved ones are old; the saved ones stay in use if that fails */
  refresh: (force?: boolean) => Promise<void>;
};

/** Exchange rates and the converter's two currencies. Rates are saved, so the converter also works offline. */
export const useRates = create<RatesState>()(
  persist(
    (set, get) => ({
      rates: null, fetchedAt: 0, from: 'USD', to: 'EUR', recent: ['USD', 'EUR', 'GBP'], mode: 'calc', status: 'idle', picking: null, tax: startTax,

      setMode: (mode) => set({ mode }),

      pick: (side, code) => set((s) => {
        if (!(code in CURRENCIES)) return s;
        const other = side === 'from' ? 'to' : 'from';
        // picking the currency on the other side swaps them, instead of converting something to itself
        const pair = s[other] === code ? { [side]: code, [other]: s[side] } : { [side]: code };
        return { ...pair, recent: [code, ...s.recent.filter((c) => c !== code)].slice(0, 5) };
      }),

      swap: () => set((s) => ({ from: s.to, to: s.from })),

      refresh: async (force = false) => {
        const { status, rates, fetchedAt } = get();
        if (status === 'loading') return;
        const age = Date.now() - fetchedAt;
        if (!force && rates && age >= 0 && age < FRESH_FOR) return;
        set({ status: 'loading' });
        const stop = new AbortController();
        const timer = setTimeout(() => stop.abort(), TIMEOUT);
        try {
          const res = await fetch(RATES_URL, { signal: stop.signal });
          const next = res.ok ? parseRates(await res.json()) : null;
          if (!next) throw new Error('No rates');
          set({ rates: next, fetchedAt: Date.now(), status: 'idle' });
        } catch {
          set({ status: 'failed' });
        } finally {
          clearTimeout(timer);
        }
      },
    }),
    persisted('rates', {
      version: 2,
      partialize: ({ rates, fetchedAt, from, to, recent, mode, tax }) => ({ rates, fetchedAt, from, to, recent, mode, tax }),
      // version 1 only knew whether the currency converter was showing
      migrate: (saved) => {
        const { on, ...rest } = saved as { on?: boolean; rates: Rates | null; fetchedAt: number; from: string; to: string; recent: string[] };
        return { ...rest, mode: on ? 'money' : 'calc', tax: startTax };
      },
    }),
  ),
);
