import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error a plain server file, without types
import { POST } from '../api/tax-rate.mjs';

const down = new Error('down');

/** Answers for the two offices, so the test never leaves this computer. */
const ask = async (body: unknown, census: unknown, california: unknown, second: unknown = down) => {
  const real = globalThis.fetch;
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => {
    asked.push(url);
    const answer = url.includes('geocoding.geo') ? census : url.includes('tigerweb') ? second : california;
    if (answer instanceof Error) throw answer;
    return Response.json(answer);
  }) as typeof fetch;
  try {
    const r: Response = await POST(new Request('https://x.test/api/tax-rate', { method: 'POST', body: JSON.stringify(body) }));
    return { status: r.status, asked, data: await r.json() };
  } finally { globalThis.fetch = real; }
};
const inState = (code: string) => ({ result: { geographies: { States: [{ STUSAB: code }] } } });
const rate = { taxRateInfo: [{ rate: 0.0875, city: 'SACRAMENTO', jurisdiction: 'SACRAMENTO' }] };

test('the tax lookup: exact in California, the state elsewhere, and clear when it cannot say', async () => {
  const sac = { lat: 38.577, lng: -121.494 };
  assert.deepEqual((await ask(sac, inState('CA'), rate)).data, { state: 'CA', rate: 8.75, city: 'Sacramento' });
  assert.deepEqual((await ask(sac, down, rate)).data, { state: 'CA', rate: 8.75, city: 'Sacramento' });
  assert.deepEqual((await ask(sac, inState('CA'), down)).data, { state: 'CA' });
  assert.deepEqual((await ask({ lat: 39.53, lng: -119.81 }, inState('NV'), rate)).data, { state: 'NV' }, 'a neighbor never gets a California rate');
  const denver = await ask({ lat: 39.739, lng: -104.985 }, inState('CO'), down);
  assert.deepEqual([denver.data, denver.asked.length], [{ state: 'CO' }, 1]);
  assert.deepEqual((await ask({ lat: 48.85, lng: 2.35 }, { result: { geographies: {} } }, down)).data, { state: null });
  const backup = await ask({ lat: 39.739, lng: -104.985 }, down, down, { features: [{ attributes: { STUSAB: 'CO' } }] });
  assert.deepEqual(backup.data, { state: 'CO' }, 'the second service steps in');
  assert.equal((await ask({ lat: 39.739, lng: -104.985 }, down, down)).status, 502);
  for (const bad of [null, {}, { lat: '1&x=2', lng: 3 }, { lat: 91, lng: 0 }]) assert.equal((await ask(bad, down, down)).status, 400);
});
