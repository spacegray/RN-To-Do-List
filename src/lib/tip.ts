import { formatNumber, normalize, type TapeLine } from './calc.ts';
import { newForm, setAbout, setTax, share, SPLIT, splitBy, withText } from './noteForm.ts';

export const TIPS = [0, 15, 18, 20, 25] as const;
export const MAX_PEOPLE = 20;

/** Everything in whole cents. `each` is the largest share, so paying it always covers the bill; `even` when all shares are the same. */
export type TipSplit = { bill: number; tip: number; total: number; each: number; even: boolean };
export function tipSplit(amount: number, percent: number, people: number): TipSplit {
  const bill = Math.round(Number((amount * 100).toPrecision(15)));
  const tip = Math.round(Number(((bill * percent) / 100).toPrecision(15)));
  const parts = share(bill + tip, Array.from({ length: people }, () => 1));
  const each = Math.max(...parts);
  return { bill, tip, total: bill + tip, each, even: parts.every((p) => p === each) };
}
const plain = (cents: number) => normalize(cents / 100);

/** What it looks like on the tape. */
export const tipLine = (t: TipSplit, percent: number, people: number): TapeLine => ({
  expr: [formatNumber(plain(t.bill)), percent ? `+ ${percent}% tip` : '', people > 1 ? `÷ ${people}` : ''].filter(Boolean).join(' '),
  result: formatNumber(plain(t.each)),
});

/** A Split a bill doc with the same numbers. The amount was the whole bill, so no tax goes on top. */
export function tipBill(t: TipSplit, percent: number, people: number) {
  const { form } = newForm('split');
  const blank = { ...form!, g: [Array.from({ length: people }, () => form!.g[0][0].map(() => ''))] };
  const f = setTax(setAbout(setAbout(blank, SPLIT.total, plain(t.bill)), SPLIT.tip, percent ? String(percent) : ''), '', '');
  return withText(splitBy(f, '50'));
}
