import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, KIND_KEYS, UNITS, chooseUnit, convertUnit, formula, searchUnits, unitsOf, type UnitChoice } from '../src/lib/units.ts';

const is = (n: number, from: string, to: string, want: number) => assert.equal(convertUnit(n, from, to), want, `${n} ${from} to ${to}`);

test('everyday conversions match the published values', () => {
  is(1, 'mi', 'km', 1.60934); is(26.2, 'mi', 'km', 42.1648); is(6, 'ft', 'cm', 182.88); is(1, 'nmi', 'm', 1852);
  is(150, 'lb', 'kg', 68.0389); is(1, 'st', 'lb', 14); is(16, 'oz', 'lb', 1);
  is(1, 'cup', 'mL', 236.588); is(1, 'gal', 'L', 3.78541); is(1, 'UK pt', 'mL', 568.261); is(3, 'tsp', 'tbsp', 1);
  is(1, 'ac', 'ft²', 43560); is(1000, 'ft²', 'm²', 92.903); is(65, 'mph', 'km/h', 104.607); is(1, 'kn', 'km/h', 1.852);
});

test('temperatures shift their zero as well as their size', () => {
  is(32, '°F', '°C', 0); is(212, '°F', '°C', 100); is(-40, '°C', '°F', -40); is(350, '°F', '°C', 176.667); is(0, '°C', 'K', 273.15); is(0, 'K', '°F', -459.67);
  assert.equal(convertUnit(-300, '°C', '°F'), null, 'colder than absolute zero');
  is(-459.67, '°F', 'K', 0);
  assert.ok(!Object.is(convertUnit(32, '°F', '°C'), -0));
});

test('every unit converts there and back within its kind, and never across kinds', () => {
  for (const k of KIND_KEYS) for (const a of unitsOf(k)) for (const b of unitsOf(k)) {
    const there = (100 * UNITS[a].size + (UNITS[a].zero ?? 0) - (UNITS[b].zero ?? 0)) / UNITS[b].size;
    const got = convertUnit(100, a, b)!;
    assert.ok(Math.abs(got - there) <= Math.abs(there) * 1e-5, `${a} ${b}`);
  }
  assert.equal(convertUnit(1, 'mi', 'kg'), null);
  assert.equal(convertUnit(NaN, 'mi', 'km'), null);
  assert.equal(convertUnit(1, 'mi', 'parsec'), null);
});

test('big and tiny amounts keep useful digits', () => {
  is(1234567, 'ft', 'in', 14814804); is(1, 'mm', 'km', 0.000001); is(12345.678, 'm', 'cm', 1234567.8);
});

test('the formula line exists for every pair of temperatures', () => {
  for (const a of unitsOf('temperature')) for (const b of unitsOf('temperature')) assert.equal(!!formula(a, b), a !== b);
  assert.equal(formula('mi', 'km'), null);
});

test('picking keeps both sides the same kind and never converts a unit to itself', () => {
  let s: UnitChoice = { from: 'mi', to: 'km', pairs: {} };
  s = chooseUnit(s, 'to', 'm'); assert.deepEqual([s.from, s.to], ['mi', 'm']);
  s = chooseUnit(s, 'from', 'm'); assert.deepEqual([s.from, s.to], ['m', 'mi'], 'swaps');
  s = chooseUnit(s, 'to', '°C'); assert.deepEqual([s.from, s.to], ['°F', '°C']);
  s = chooseUnit(s, 'from', 'cm'); assert.deepEqual([s.from, s.to], ['cm', 'mi'], 'remembers the last lengths');
  assert.equal(chooseUnit(s, 'from', 'nope'), s);
  for (const u of Object.keys(UNITS)) for (const side of ['from', 'to'] as const) {
    const r = chooseUnit(s, side, u);
    assert.equal(r[side], u); assert.notEqual(r.from, r.to); assert.equal(UNITS[r.from].kind, UNITS[r.to].kind);
  }
  assert.deepEqual(chooseUnit({ from: 'mi', to: 'km', pairs: { weight: ['kg', 'cup'] } }, 'from', 'lb').to, 'kg', 'ignores a damaged pair');
});

test('search finds units by short name, name, or another spelling', () => {
  assert.equal(searchUnits('kg')[0], 'kg'); assert.equal(searchUnits('c')[0], '°C'); assert.equal(searchUnits('Pounds')[0], 'lb');
  assert.ok(searchUnits('litres').includes('L')); assert.ok(searchUnits('square f').includes('ft²')); assert.ok(searchUnits('sqft').includes('ft²'));
  assert.deepEqual(searchUnits('zzz'), []); assert.deepEqual(searchUnits(' '), []);
  for (const k of KIND_KEYS) assert.ok(KINDS[k].pair.every((u) => UNITS[u].kind === k));
});
