/*
 * Sales tax where someone is. California publishes exact rates by location, but not in a way browsers can read, so this
 * asks for them; the US Census Bureau says which state it is. Nothing is saved or logged, and neither office sees who asked.
 */

const headers = { 'Cache-Control': 'no-store' };
const get = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};
const nice = (city) => city.toLowerCase().replace(/(^|[\s-])[a-z]/g, (c) => c.toUpperCase());

export async function POST(request) {
  let at;
  try { at = await request.json(); } catch { at = null; }
  const lat = at?.lat;
  const lng = at?.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) {
    return Response.json({ error: 'location' }, { status: 400, headers });
  }
  // California's box on the map; its service has nothing for the neighbors inside it
  const nearCalifornia = lat > 32.4 && lat < 42.1 && lng > -124.6 && lng < -114;
  const [where, exact] = await Promise.allSettled([
    get(`https://geocoding.geo.census.gov/geocoder/geographies/coordinates?x=${lng}&y=${lat}&benchmark=Public_AR_Current&vintage=Current_Current&layers=States&format=json`),
    nearCalifornia ? get(`https://services.maps.cdtfa.ca.gov/api/taxrate/GetRateByLngLat?longitude=${lng}&latitude=${lat}`) : null,
  ]);
  const state = where.value?.result?.geographies?.States?.[0]?.STUSAB ?? null;
  const found = exact.value?.taxRateInfo?.[0];
  if (typeof found?.rate === 'number' && (state === 'CA' || where.status === 'rejected')) {
    return Response.json({ state: 'CA', rate: Number((found.rate * 100).toFixed(3)), city: nice(String(found.city || found.jurisdiction || '')) }, { headers });
  }
  if (where.status === 'rejected') return Response.json({ error: 'unavailable' }, { status: 502, headers });
  return Response.json({ state }, { headers });
}
