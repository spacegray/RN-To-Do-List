/*
 * Currency conversion: pure functions, so they run under `node --test`. Rates are stored as "units per 1 euro"
 * (that's how the service publishes them) and any pair is worked out from two of them.
 */

export const CURRENCIES: Record<string, string> = {
  AED: 'UAE dirham', ARS: 'Argentine peso', AUD: 'Australian dollar', BDT: 'Bangladeshi taka', BRL: 'Brazilian real',
  CAD: 'Canadian dollar', CHF: 'Swiss franc', CLP: 'Chilean peso', CNY: 'Chinese yuan', COP: 'Colombian peso',
  CRC: 'Costa Rican colón', CZK: 'Czech koruna', DKK: 'Danish krone', DOP: 'Dominican peso', EGP: 'Egyptian pound',
  EUR: 'Euro', GBP: 'British pound', HKD: 'Hong Kong dollar', HUF: 'Hungarian forint', IDR: 'Indonesian rupiah',
  ILS: 'Israeli shekel', INR: 'Indian rupee', ISK: 'Icelandic króna', JMD: 'Jamaican dollar', JOD: 'Jordanian dinar',
  JPY: 'Japanese yen', KES: 'Kenyan shilling', KRW: 'South Korean won', KWD: 'Kuwaiti dinar', LKR: 'Sri Lankan rupee',
  MAD: 'Moroccan dirham', MXN: 'Mexican peso', MYR: 'Malaysian ringgit', NGN: 'Nigerian naira', NOK: 'Norwegian krone',
  NZD: 'New Zealand dollar', PEN: 'Peruvian sol', PHP: 'Philippine peso', PKR: 'Pakistani rupee', PLN: 'Polish złoty',
  QAR: 'Qatari riyal', RON: 'Romanian leu', SAR: 'Saudi riyal', SEK: 'Swedish krona', SGD: 'Singapore dollar',
  THB: 'Thai baht', TRY: 'Turkish lira', TWD: 'New Taiwan dollar', UAH: 'Ukrainian hryvnia', USD: 'US dollar',
  VND: 'Vietnamese dong', ZAR: 'South African rand',
};
export const CODES = Object.keys(CURRENCIES);

const SIGNS: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', JPY: '¥', THB: '฿', INR: '₹', KRW: '₩', VND: '₫', PHP: '₱', ILS: '₪', UAH: '₴', NGN: '₦', CRC: '₡' };
/** "€", when a currency has a sign of its own: a dollar that isn't American goes by its code. */
export const signOf = (code: string) => SIGNS[code] ?? '';
const NO_CENTS = new Set(['CLP', 'ISK', 'JPY', 'KRW', 'VND']);
const THREE = new Set(['JOD', 'KWD']);
const decimals = (code: string) => (NO_CENTS.has(code) ? 0 : THREE.has(code) ? 3 : 2);

/** Units per 1 euro, and the day each rate was published ("2026-12-21"). */
export type Rates = Record<string, { rate: number; date: string }>;

export const RATES_URL = `https://api.frankfurter.dev/v2/rates?base=EUR&quotes=${CODES.filter((c) => c !== 'EUR').join(',')}`;

/** Reads the service's answer, keeping only rates that make sense. Null when there's nothing usable in it. */
export function parseRates(body: unknown): Rates | null {
  if (!Array.isArray(body)) return null;
  const out: Rates = {};
  for (const row of body as { base?: unknown; quote?: unknown; rate?: unknown; date?: unknown }[]) {
    if (!row || row.base !== 'EUR' || typeof row.quote !== 'string' || !(row.quote in CURRENCIES)) continue;
    if (typeof row.rate !== 'number' || !Number.isFinite(row.rate) || row.rate <= 0) continue;
    if (typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) continue;
    out[row.quote] = { rate: row.rate, date: row.date };
  }
  const dates = Object.values(out).map((r) => r.date).sort();
  if (!dates.length) return null;
  out.EUR = { rate: 1, date: dates[dates.length - 1] };
  return out;
}

/** How many `to` you get for one `from`, or null when either rate is missing. */
export function rateFor(rates: Rates | null, from: string, to: string): number | null {
  const a = rates?.[from], b = rates?.[to];
  if (from === to) return 1;
  return a && b ? b.rate / a.rate : null;
}

/** The older of the two rates' dates: the pair is only as fresh as that. */
export function pairDate(rates: Rates | null, from: string, to: string): string | null {
  const a = rates?.[from]?.date, b = rates?.[to]?.date;
  return a && b ? (a < b ? a : b) : null;
}

const group = (s: string) => {
  const [int, frac] = s.split('.');
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (frac ? `.${frac}` : '');
};

/** Rounded to what the currency uses (yen have no cents). Tiny amounts keep enough digits to not read as zero. */
export function roundMoney(n: number, code: string): number {
  const d = decimals(code);
  if (n !== 0 && Math.abs(n) < 10 ** -d * 10) return Number(n.toPrecision(2));
  if (Math.abs(n) >= 1e15) return n;
  // shifting the point in the text, not by multiplying, so 1.005 rounds up to 1.01
  return Math.sign(n) * Number(`${Math.round(Number(`${Math.abs(n)}e${d}`))}e-${d}`);
}

/** "1,234.50", "1,500" for yen, "0.0043" for tiny amounts, "1.20e+21" for absurd ones. */
export function formatMoney(n: number, code: string): string {
  const r = roundMoney(n, code);
  const abs = Math.abs(r);
  const sign = r < 0 ? '-' : '';
  if (abs >= 1e15) return sign + abs.toExponential(2);
  const d = decimals(code);
  const plain = abs.toFixed(d);
  if (abs !== 0 && Number(plain) !== abs) return sign + abs.toFixed(Math.min(12, 1 - Math.floor(Math.log10(abs)))).replace(/0+$/, '');
  return sign + group(plain);
}

/** The rate line: four decimals, or four meaningful digits when the rate is small ("0.00005361"). */
export function formatRate(rate: number): string {
  if (rate >= 1000) return group(rate.toFixed(2));
  if (rate >= 1) return rate.toFixed(4);
  return rate.toFixed(Math.min(12, 3 - Math.floor(Math.log10(rate))));
}

/** "Dec 21" from "2026-12-21", without the date shifting by a day in western time zones. */
export function formatRateDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Picker search: matches the code or any part of the name, ignoring case and accents. */
export function searchCurrencies(q: string): string[] {
  const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').toLowerCase();
  const needle = fold(q.trim());
  return needle ? CODES.filter((c) => fold(`${c} ${CURRENCIES[c]}`).includes(needle)) : CODES;
}
