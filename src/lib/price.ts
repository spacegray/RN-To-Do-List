import { formatNumber, normalize, type TapeLine } from './calc.ts';

/* The final price after a discount and sales tax. Tax is worked out on the discounted price, as at the till. */

export const DISCOUNTS = ['10', '20', '25', '30', '50'] as const;
export const MAX_DISCOUNT = 100;
export const MAX_TAX = 30;

/** Everything in whole cents. */
export type FinalPrice = { price: number; off: number; sale: number; tax: number; total: number };
const cents = (n: number) => Math.round(Number(n.toPrecision(15)));
export function finalPrice(amount: number, discount: number, taxRate: number): FinalPrice {
  const price = cents(amount * 100);
  const off = cents((price * discount) / 100);
  const sale = price - off;
  const tax = cents((sale * taxRate) / 100);
  return { price, off, sale, tax, total: sale + tax };
}

/** What someone typed in a percent box, tidied ("7,5" is 7.5). Null when it can't be a percent up to `max`: keep what was there. */
export function typedPercent(text: string, max: number): string | null {
  const t = text.replace(/[%\s]/g, '').replace(',', '.');
  if (!/^\d*\.?\d{0,3}$/.test(t)) return null;
  return Number(t === '.' ? 0 : t) > max ? null : t;
}
export const percentOf = (text: string): number => Number(text) || 0;

/** What it looks like on the tape. */
export const priceLine = (p: FinalPrice, discount: number, taxRate: number): TapeLine => ({
  expr: [formatNumber(normalize(p.price / 100)), discount ? `− ${discount}%` : '', taxRate ? `+ ${taxRate}% tax` : ''].filter(Boolean).join(' '),
  result: formatNumber(normalize(p.total / 100)),
});
