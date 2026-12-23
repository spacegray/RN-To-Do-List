/*
 * Ways to pay someone back on a split bill. Venmo and PayPal have public pages, so a username becomes a link; the others
 * don't, so there the phone number or email can be copied, and a phone number opens a message (Apple Cash is sent there).
 */

export type PayWay = { id: string; name: string; field: string | null; hint: string };
export const PAY_WAYS: PayWay[] = [
  { id: 'venmo', name: 'Venmo', field: 'Venmo username', hint: '@username' },
  { id: 'paypal', name: 'PayPal', field: 'PayPal.me username', hint: 'username' },
  { id: 'applepay', name: 'Apple Pay', field: 'Phone number or email', hint: 'Phone or email' },
  { id: 'zelle', name: 'Zelle', field: 'Phone number or email', hint: 'Phone or email' },
  { id: 'applecash', name: 'Apple Cash', field: 'Phone number or email', hint: 'Phone or email' },
  { id: 'cash', name: 'Cash $', field: null, hint: '' },
  { id: 'iou', name: 'IOU', field: 'Who owes whom', hint: 'Sam owes Jo' },
];
export const payWay = (id: string | undefined) => PAY_WAYS.find((w) => w.id === id) ?? null;

/** The username on its own, also from "@name" or a pasted profile link. */
const username = (typed: string) => typed.trim()
  .replace(/^(https?:\/\/)?(www\.)?(venmo\.com\/(u\/)?|paypal\.me\/|paypal\.com\/paypalme\/)/i, '').replace(/[/?#].*$/, '').replace(/^@/, '');

/** Where the way to pay opens, only ever built from a well-formed username or phone number. */
export function payLink(id: string, typed: string): string | null {
  const name = username(typed);
  if (id === 'venmo') return /^[\w-]{3,30}$/.test(name) ? `https://venmo.com/u/${name}` : null;
  if (id === 'paypal') return /^[a-z0-9]{1,20}$/i.test(name) ? `https://paypal.me/${name}` : null;
  if (id !== 'applepay' && id !== 'applecash') return null;
  const phone = typed.replace(/[\s().-]/g, '');
  return /^\+?\d{7,15}$/.test(phone) ? `sms:${phone}` : null;
}
