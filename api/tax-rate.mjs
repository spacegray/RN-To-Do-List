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

/** The state's two letters, or null outside the US. The Census Bureau has two services for this; the second is asked if the first fails. */
async function stateAt(lat, lng) {
  try {
    const r = await get(`https://geocoding.geo.census.gov/geocoder/geographies/coordinates?x=${lng}&y=${lat}&benchmark=Public_AR_Current&vintage=Current_Current&layers=States&format=json`);
    if (!r?.result) throw new Error('no answer');
    return r.result.geographies?.States?.[0]?.STUSAB ?? null;
  } catch {
    const r = await get(`https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/0/query?geometry=${lng},${lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=STUSAB&returnGeometry=false&f=json`);
    if (!Array.isArray(r?.features)) throw new Error('no answer');
    return r.features[0]?.attributes?.STUSAB ?? null;
  }
}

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
    stateAt(lat, lng),
    nearCalifornia ? get(`https://services.maps.cdtfa.ca.gov/api/taxrate/GetRateByLngLat?longitude=${lng}&latitude=${lat}`) : null,
  ]);
  const state = where.value ?? null;
  const found = exact.value?.taxRateInfo?.[0];
  if (typeof found?.rate === 'number' && (state === 'CA' || where.status === 'rejected')) {
    return Response.json({ state: 'CA', rate: Number((found.rate * 100).toFixed(3)), city: nice(String(found.city || found.jurisdiction || '')) }, { headers });
  }
  if (where.status === 'rejected') return Response.json({ error: 'unavailable' }, { status: 502, headers });
  return Response.json({ state }, { headers });
}
