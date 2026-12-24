import { test } from 'node:test';
import assert from 'node:assert/strict';
import { degrees, forecastFor, forecastUrl, near, placesUrl, readForecast, readPlaces, sayWeather, skyOf } from '../src/lib/weather.ts';

test('weather codes become one of seven skies', () => {
  const cases: [number, string][] = [[0, 'sun'], [1, 'sun'], [2, 'partly'], [3, 'cloud'], [45, 'fog'], [48, 'fog'], [51, 'rain'], [67, 'rain'], [71, 'snow'], [77, 'snow'], [80, 'rain'], [82, 'rain'], [85, 'snow'], [86, 'snow'], [95, 'storm'], [97, 'storm'], [99, 'storm']];
  for (const [code, sky] of cases) assert.equal(skyOf(code), sky, String(code));
});

test('a forecast is read by day, leaving out days with gaps', () => {
  const days = readForecast({ daily: {
    time: ['2026-12-24', '2026-12-25', '2026-12-26', 'soon'], weather_code: [63, 0, null, 0],
    temperature_2m_max: [14.4, 20, 18, 1], temperature_2m_min: [10.6, 9, 8, 1], precipitation_probability_max: [81, null, 5, 1],
  } });
  assert.deepEqual(days, {
    '2026-12-24': { sky: 'rain', high: 14.4, low: 10.6, wet: 81 },
    '2026-12-25': { sky: 'sun', high: 20, low: 9, wet: null },
  });
  for (const bad of [null, {}, { error: true, reason: 'x' }, { daily: { time: 'x' } }, []]) assert.equal(readForecast(bad), null);
});

test('degrees and the spoken forecast', () => {
  assert.equal(degrees(0, 'F'), 32);
  assert.equal(degrees(14.4, 'F'), 58);
  assert.equal(degrees(14.4, 'C'), 14);
  assert.equal(sayWeather({ sky: 'rain', high: 14.4, low: 10.6, wet: 81 }, 'F'), 'Rain, high 58, low 51, 81% chance of rain');
  assert.equal(sayWeather({ sky: 'sun', high: 20, low: 9, wet: 3 }, 'C'), 'Sunny, high 20, low 9');
});

test('past days have no forecast', () => {
  const at = (d: number) => new Date(2026, 11, d, 12).getTime();
  const w = { sky: 'sun' as const, high: 1, low: 0, wet: null };
  const days = { '2026-12-23': w, '2026-12-24': w };
  assert.equal(forecastFor(days, at(23), at(24)), undefined);
  assert.equal(forecastFor(days, at(24), at(24)), w);
  assert.equal(forecastFor(days, at(25), at(24)), undefined);
});

test('places are named apart, rounded, and never sent more precisely than about 10 km', () => {
  const places = readPlaces({ results: [
    { name: 'San Diego', admin1: 'California', country: 'United States', latitude: 32.71571, longitude: -117.16472 },
    { name: 'San Diego', admin1: 'Texas', country: 'United States', latitude: 27.76, longitude: -98.24 },
    { name: 'Singapore', country: 'Singapore', latitude: 1.28967, longitude: 103.85007 },
    { name: 'Nowhere' },
  ] });
  assert.deepEqual(places.map((p) => p.name), ['San Diego, California, United States', 'San Diego, Texas, United States', 'Singapore']);
  assert.deepEqual([places[0].lat, places[0].lng], [32.7, -117.2]);
  assert.equal(near(-117.16472), -117.2);
  assert.match(forecastUrl(places[0]), /latitude=32\.7&longitude=-117\.2&timezone=auto&forecast_days=16/);
  assert.equal(new URL(placesUrl(' São Paulo & co ')).searchParams.get('name'), 'São Paulo & co');
  assert.deepEqual(readPlaces({}), []);
});
