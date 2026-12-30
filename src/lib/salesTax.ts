/*
 * Sales tax for a split bill, or a price in the calculator. It starts at the US average. "Use my location" asks our own /api/tax-rate, which answers
 * with the exact rate in California and with the state anywhere else in the US; for those, the state's average is used.
 * Averages are state and local tax together, from the Tax Foundation, as of July 1, 2026.
 */

export const US_AVERAGE = 7.53;
export const STATE_AVERAGE: Record<string, [name: string, rate: number]> = {
  AL: ['Alabama', 9.46], AK: ['Alaska', 1.82], AZ: ['Arizona', 8.52], AR: ['Arkansas', 9.46], CA: ['California', 8.99], CO: ['Colorado', 7.89],
  CT: ['Connecticut', 6.35], DE: ['Delaware', 0], FL: ['Florida', 6.98], GA: ['Georgia', 7.49], HI: ['Hawaii', 4.5], ID: ['Idaho', 6.03],
  IL: ['Illinois', 8.96], IN: ['Indiana', 7], IA: ['Iowa', 6.94], KS: ['Kansas', 8.69], KY: ['Kentucky', 6], LA: ['Louisiana', 10.11],
  ME: ['Maine', 5.5], MD: ['Maryland', 6], MA: ['Massachusetts', 6.25], MI: ['Michigan', 6], MN: ['Minnesota', 8.14], MS: ['Mississippi', 7.06],
  MO: ['Missouri', 8.44], MT: ['Montana', 0], NE: ['Nebraska', 6.98], NV: ['Nevada', 8.24], NH: ['New Hampshire', 0], NJ: ['New Jersey', 6.6],
  NM: ['New Mexico', 7.67], NY: ['New York', 8.54], NC: ['North Carolina', 7], ND: ['North Dakota', 7.09], OH: ['Ohio', 7.29], OK: ['Oklahoma', 9.06],
  OR: ['Oregon', 0], PA: ['Pennsylvania', 6.34], RI: ['Rhode Island', 7], SC: ['South Carolina', 7.49], SD: ['South Dakota', 6.11],
  TN: ['Tennessee', 9.61], TX: ['Texas', 8.2], UT: ['Utah', 7.42], VT: ['Vermont', 6.39], VA: ['Virginia', 5.77], WA: ['Washington', 9.51],
  WV: ['West Virginia', 6.59], WI: ['Wisconsin', 5.72], WY: ['Wyoming', 5.56], DC: ['District of Columbia', 6],
};

export type LocalTax = { rate: string; place: string };
const percent = (n: number) => String(Number(n.toFixed(3)));

/** Turns the answer from /api/tax-rate into a rate to fill in. Null when it's outside the US or not understood. */
export function readTax(raw: unknown): LocalTax | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const state = typeof r.state === 'string' && Object.hasOwn(STATE_AVERAGE, r.state) ? STATE_AVERAGE[r.state] : null;
  if (!state) return null;
  if (typeof r.rate === 'number' && r.rate >= 0 && r.rate <= 25) {
    const city = typeof r.city === 'string' ? r.city.trim().slice(0, 60) : '';
    return { rate: percent(r.rate), place: city ? `${city}, ${r.state}` : state[0] };
  }
  return { rate: percent(state[1]), place: `${state[0]} average` };
}

export type TaxProblem = 'denied' | 'nowhere' | 'failed';
export const TAX_TROUBLE: Record<TaxProblem, string> = {
  denied: "Location is off for this site, so the rate wasn't changed. You can type it from your receipt.",
  nowhere: "We only have rates for the United States. You can type the rate from your receipt.",
  failed: "Couldn't look up the rate just now. Try again, or type it from your receipt.",
};
export const canLocate = () => typeof navigator !== 'undefined' && typeof window !== 'undefined' && !!navigator.geolocation;

/** Asks the browser where we are (it asks the person first), then for the rate there. */
export async function localTax(): Promise<LocalTax | TaxProblem> {
  let at: GeolocationPosition;
  try {
    at = await new Promise((yes, no) => navigator.geolocation.getCurrentPosition(yes, no, { timeout: 10000, maximumAge: 600000 }));
  } catch (e) { return (e as GeolocationPositionError)?.code === 1 ? 'denied' : 'failed'; }
  try {
    // about 100 meters: enough for a city's edge, no closer
    const near = (n: number) => Number(n.toFixed(3));
    const r = await fetch('/api/tax-rate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(12000),
      body: JSON.stringify({ lat: near(at.coords.latitude), lng: near(at.coords.longitude) }),
    });
    if (!r.ok) return 'failed';
    return readTax(await r.json()) ?? 'nowhere';
  } catch { return 'failed'; }
}
