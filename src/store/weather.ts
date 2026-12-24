import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persisted } from './persist';
import { forecastUrl, near, placesUrl, readForecast, readPlaces, type DayWeather, type Place, type Unit } from '../lib/weather';

const FRESH_FOR = 3 * 3600000;
const RETRY = 5 * 60000;

/** Fahrenheit where it's what people use. */
const homeUnit = (): Unit => {
  try { return /-(US|LR|KY|BS|BZ|PW|FM|MH)\b/i.test(new Intl.DateTimeFormat().resolvedOptions().locale) ? 'F' : 'C'; } catch { return 'F'; }
};
const get = async (url: string) => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10000);
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json() as unknown;
  } finally { clearTimeout(timer); }
};

type WeatherState = {
  place: Place | null;
  unit: Unit;
  days: Record<string, DayWeather>;
  fetchedAt: number;
  setUnit: (unit: Unit) => void;
  /** shows a place's forecast; null turns the weather off */
  choose: (place: Place | null) => void;
  /** gets a new forecast when the saved one is old; the saved one stays if that fails */
  refresh: () => Promise<void>;
};

let tried = 0; // the last attempt, so a broken connection isn't asked over and over

/** The forecast for one place. It stays on this device, and signing out clears it. */
export const useWeather = create<WeatherState>()(
  persist(
    (set, state) => ({
      place: null, unit: homeUnit(), days: {}, fetchedAt: 0,
      setUnit: (unit) => set({ unit }),
      choose: (place) => { tried = 0; set({ place, days: {}, fetchedAt: 0 }); void state().refresh(); },
      refresh: async () => {
        const { place, fetchedAt } = state();
        const now = Date.now();
        if (!place || (now >= fetchedAt && now - fetchedAt < FRESH_FOR) || (now >= tried && now - tried < RETRY)) return;
        tried = now;
        try {
          const days = readForecast(await get(forecastUrl(place)));
          // another place may have been picked, or the device cleared, while this was on its way
          if (days && state().place === place) set({ days, fetchedAt: Date.now() });
        } catch { /* offline: keep what we have */ }
      },
    }),
    persisted('weather', { version: 1, partialize: ({ place, unit, days, fetchedAt }) => ({ place, unit, days, fetchedAt }) }),
  ),
);

export const clearWeather = () => { tried = 0; useWeather.setState({ place: null, days: {}, fetchedAt: 0 }); };

/** Null when the search itself failed. */
export const findPlaces = async (text: string): Promise<Place[] | null> => {
  try { return readPlaces(await get(placesUrl(text))); } catch { return null; }
};

/** Where the person is, to about 10 km. The browser asks them first. */
export async function placeHere(): Promise<Place | 'denied' | 'failed'> {
  try {
    const at = await new Promise<GeolocationPosition>((yes, no) => navigator.geolocation.getCurrentPosition(yes, no, { timeout: 10000, maximumAge: 600000 }));
    return { name: 'Near you', lat: near(at.coords.latitude), lng: near(at.coords.longitude) };
  } catch (e) { return (e as GeolocationPositionError)?.code === 1 ? 'denied' : 'failed'; }
}
