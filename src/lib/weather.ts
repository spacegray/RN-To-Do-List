import { dayKey } from './calendar.ts';

/*
 * The forecast for the calendar views, from Open-Meteo (free for non-commercial use, no key, CC BY 4.0: credit them
 * wherever it's shown). Places are looked up by the same service. Temperatures are kept in Celsius and shown in either.
 */

export type Sky = 'sun' | 'partly' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';
export type DayWeather = { sky: Sky; high: number; low: number; /** chance of rain or snow, 0 to 100 */ wet: number | null };
export type Place = { name: string; lat: number; lng: number };
export type Unit = 'F' | 'C';

/** The furthest ahead Open-Meteo forecasts, in days. */
const DAYS = 16;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** WMO weather codes, the ones Open-Meteo sends. */
export function skyOf(code: number): Sky {
  if (code <= 1) return 'sun';
  if (code === 2) return 'partly';
  if (code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return code >= 51 ? 'rain' : 'cloud';
}
export const SKY_NAME: Record<Sky, string> = { sun: 'Sunny', partly: 'Partly cloudy', cloud: 'Cloudy', fog: 'Fog', rain: 'Rain', snow: 'Snow', storm: 'Thunderstorms' };

export const degrees = (celsius: number, unit: Unit) => Math.round(unit === 'F' ? (celsius * 9) / 5 + 32 : celsius);

/** "Rain, high 58, low 51, 80% chance of rain", for screen readers. */
export function sayWeather(w: DayWeather, unit: Unit): string {
  const wet = w.wet != null && w.wet >= 20 ? `, ${w.wet}% chance of ${w.sky === 'snow' ? 'snow' : 'rain'}` : '';
  return `${SKY_NAME[w.sky]}, high ${degrees(w.high, unit)}, low ${degrees(w.low, unit)}${wet}`;
}

export function forecastUrl(p: Place): string {
  const q = new URLSearchParams({
    latitude: String(p.lat), longitude: String(p.lng), timezone: 'auto', forecast_days: String(DAYS),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

/** Open-Meteo's answer by day ("2026-12-24"). Days with anything missing are left out; null when it isn't a forecast. */
export function readForecast(raw: unknown): Record<string, DayWeather> | null {
  const d = obj(obj(raw).daily);
  const [codes, highs, lows, wets] = [d.weather_code, d.temperature_2m_max, d.temperature_2m_min, d.precipitation_probability_max].map(list);
  const out: Record<string, DayWeather> = {};
  list(d.time).forEach((day, i) => {
    const [code, high, low, wet] = [codes[i], highs[i], lows[i], wets[i]];
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !num(code) || !num(high) || !num(low)) return;
    out[day] = { sky: skyOf(code), high, low, wet: num(wet) ? Math.round(wet) : null };
  });
  return Object.keys(out).length ? out : null;
}

export const placesUrl = (text: string) =>
  `https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: text.trim().slice(0, 80), count: '5', language: 'en' })}`;

/** The places a search found, named so two towns called the same can be told apart. */
export function readPlaces(raw: unknown): Place[] {
  const out: Place[] = [];
  for (const r of list(obj(raw).results).map(obj)) {
    if (typeof r.name !== 'string' || !num(r.latitude) || !num(r.longitude)) continue;
    const area = [r.admin1, r.country].filter((s): s is string => typeof s === 'string' && s !== r.name);
    const name = [r.name, ...area].join(', ').slice(0, 90);
    if (!out.some((p) => p.name === name)) out.push({ name, lat: near(r.latitude), lng: near(r.longitude) });
  }
  return out;
}

/** About 10 km: plenty for a forecast, and too wide to point at a home. */
export const near = (n: number) => Math.round(n * 10) / 10;

/** Today's forecast and later; yesterday's is no use. */
export const forecastFor = (days: Record<string, DayWeather>, day: number, now: number) =>
  (dayKey(day) < dayKey(now) ? undefined : days[dayKey(day)]);
