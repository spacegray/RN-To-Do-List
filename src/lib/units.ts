/*
 * Unit conversion: pure functions, so they run under `node --test`. Every unit knows its size in its kind's base unit
 * (meters, grams, liters, square meters, meters per second); the sizes are the legal definitions, not rounded ones.
 * Temperatures also start from a different zero, so they carry an offset.
 */

export type Kind = 'length' | 'weight' | 'volume' | 'temperature' | 'area' | 'speed';
type Unit = { kind: Kind; name: string; size: number; /** where this scale's zero sits on the base scale */ zero?: number; /** other words people search for */ also?: string };

export const KINDS: Record<Kind, { label: string; pair: [string, string] }> = {
  length: { label: 'Length', pair: ['mi', 'km'] },
  weight: { label: 'Weight', pair: ['lb', 'kg'] },
  volume: { label: 'Volume', pair: ['cup', 'mL'] },
  temperature: { label: 'Temperature', pair: ['°F', '°C'] },
  area: { label: 'Area', pair: ['ft²', 'm²'] },
  speed: { label: 'Speed', pair: ['mph', 'km/h'] },
};
export const KIND_KEYS = Object.keys(KINDS) as Kind[];

const IN = 0.0254, LB = 453.59237, GAL = 3.785411784, UK_GAL = 4.54609;

export const UNITS: Record<string, Unit> = {
  mm: { kind: 'length', name: 'Millimeters', size: 0.001, also: 'millimetres' },
  cm: { kind: 'length', name: 'Centimeters', size: 0.01, also: 'centimetres' },
  m: { kind: 'length', name: 'Meters', size: 1, also: 'metres' },
  km: { kind: 'length', name: 'Kilometers', size: 1000, also: 'kilometres' },
  in: { kind: 'length', name: 'Inches', size: IN, also: 'inch' },
  ft: { kind: 'length', name: 'Feet', size: IN * 12, also: 'foot' },
  yd: { kind: 'length', name: 'Yards', size: IN * 36 },
  mi: { kind: 'length', name: 'Miles', size: 1609.344 },
  nmi: { kind: 'length', name: 'Nautical miles', size: 1852 },

  mg: { kind: 'weight', name: 'Milligrams', size: 0.001 },
  g: { kind: 'weight', name: 'Grams', size: 1 },
  kg: { kind: 'weight', name: 'Kilograms', size: 1000, also: 'kilos' },
  t: { kind: 'weight', name: 'Metric tons', size: 1e6, also: 'tonnes' },
  oz: { kind: 'weight', name: 'Ounces', size: LB / 16 },
  lb: { kind: 'weight', name: 'Pounds', size: LB, also: 'lbs' },
  st: { kind: 'weight', name: 'Stone', size: LB * 14 },
  ton: { kind: 'weight', name: 'US tons', size: LB * 2000, also: 'short tons' },

  mL: { kind: 'volume', name: 'Milliliters', size: 0.001, also: 'millilitres cc' },
  L: { kind: 'volume', name: 'Liters', size: 1, also: 'litres' },
  tsp: { kind: 'volume', name: 'US teaspoons', size: GAL / 768 },
  tbsp: { kind: 'volume', name: 'US tablespoons', size: GAL / 256 },
  'fl oz': { kind: 'volume', name: 'US fluid ounces', size: GAL / 128 },
  cup: { kind: 'volume', name: 'US cups', size: GAL / 16 },
  pt: { kind: 'volume', name: 'US pints', size: GAL / 8 },
  qt: { kind: 'volume', name: 'US quarts', size: GAL / 4 },
  gal: { kind: 'volume', name: 'US gallons', size: GAL },
  'UK pt': { kind: 'volume', name: 'Imperial pints', size: UK_GAL / 8, also: 'british' },
  'UK gal': { kind: 'volume', name: 'Imperial gallons', size: UK_GAL, also: 'british' },

  '°C': { kind: 'temperature', name: 'Celsius', size: 1, zero: 273.15, also: 'centigrade degrees' },
  '°F': { kind: 'temperature', name: 'Fahrenheit', size: 5 / 9, zero: 273.15 - 160 / 9, also: 'degrees' },
  K: { kind: 'temperature', name: 'Kelvin', size: 1, zero: 0 },

  'cm²': { kind: 'area', name: 'Square centimeters', size: 0.0001, also: 'centimetres cm2' },
  'm²': { kind: 'area', name: 'Square meters', size: 1, also: 'metres m2 sqm' },
  'km²': { kind: 'area', name: 'Square kilometers', size: 1e6, also: 'kilometres km2' },
  ha: { kind: 'area', name: 'Hectares', size: 10000 },
  'in²': { kind: 'area', name: 'Square inches', size: IN ** 2, also: 'in2' },
  'ft²': { kind: 'area', name: 'Square feet', size: (IN * 12) ** 2, also: 'ft2 sqft sq ft foot' },
  'yd²': { kind: 'area', name: 'Square yards', size: (IN * 36) ** 2, also: 'yd2' },
  ac: { kind: 'area', name: 'Acres', size: 4046.8564224 },
  'mi²': { kind: 'area', name: 'Square miles', size: 1609.344 ** 2, also: 'mi2' },

  mph: { kind: 'speed', name: 'Miles per hour', size: 0.44704 },
  'km/h': { kind: 'speed', name: 'Kilometers per hour', size: 1 / 3.6, also: 'kph kmh kilometres' },
  'm/s': { kind: 'speed', name: 'Meters per second', size: 1, also: 'metres' },
  'ft/s': { kind: 'speed', name: 'Feet per second', size: IN * 12, also: 'fps' },
  kn: { kind: 'speed', name: 'Knots', size: 1852 / 3600 },
};
export const unitsOf = (kind: Kind) => Object.keys(UNITS).filter((u) => UNITS[u].kind === kind);

/** Six meaningful digits, or cents-like precision once the number is in the thousands. Drops 0.1 + 0.2 noise. */
export function roundUnit(n: number): number {
  const abs = Math.abs(n);
  if (abs >= 1e12) return n;
  return Number(abs >= 10000 ? n.toFixed(2) : n.toPrecision(6)) + 0;
}

/** Null when the two don't measure the same thing, or for a temperature below absolute zero. */
export function convertUnit(n: number, from: string, to: string): number | null {
  const a = UNITS[from], b = UNITS[to];
  if (!a || !b || a.kind !== b.kind || !Number.isFinite(n)) return null;
  const base = n * a.size + (a.zero ?? 0);
  if (a.kind === 'temperature' && base < -1e-9) return null;
  if (from === to) return n;
  const out = (base - (b.zero ?? 0)) / b.size;
  // 32 °F is 0 °C, not the 0.00000000000006 left over from the subtraction
  return Number.isFinite(out) ? roundUnit(a.kind === 'temperature' ? Math.round(out * 1e6) / 1e6 : out) : null;
}

const FORMULAS: Record<string, string> = {
  '°F>°C': '°C = (°F − 32) ÷ 1.8', '°C>°F': '°F = °C × 1.8 + 32', '°C>K': 'K = °C + 273.15', 'K>°C': '°C = K − 273.15',
  '°F>K': 'K = (°F + 459.67) ÷ 1.8', 'K>°F': '°F = K × 1.8 − 459.67',
};

/** The formula for a temperature; null for the rest, where "1 mi = 1.60934 km" says it. */
export const formula = (from: string, to: string) => FORMULAS[`${from}>${to}`] ?? null;

export type UnitChoice = { from: string; to: string; /** the last two used for each kind */ pairs: Partial<Record<Kind, [string, string]>> };

/** Choosing a unit of another kind brings that kind's last pair with it, so the two sides always match. */
export function chooseUnit(s: UnitChoice, side: 'from' | 'to', unit: string): UnitChoice {
  const next = UNITS[unit];
  if (!next) return s;
  const kind = UNITS[s.from]?.kind;
  const saved = s.pairs[next.kind];
  const usable = saved?.every((u) => UNITS[u]?.kind === next.kind) ? saved : KINDS[next.kind].pair;
  let [from, to] = kind === next.kind && UNITS[s.to]?.kind === kind ? [s.from, s.to] : usable;
  if (side === 'from') { if (unit === to) to = from; from = unit; } else { if (unit === from) from = to; to = unit; }
  if (from === to) { const other = KINDS[next.kind].pair.find((u) => u !== unit)!; if (side === 'from') to = other; else from = other; }
  return { from, to, pairs: { ...s.pairs, [next.kind]: [from, to] } };
}

/** Picker search: the short name exactly, or the start of any word in the unit's names. Exact short names come first. */
export function searchUnits(q: string): string[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return [];
  const hit = (u: string) => {
    if (u.toLowerCase() === needle || u.toLowerCase().replace('°', '') === needle) return 0;
    return ` ${UNITS[u].name} ${UNITS[u].also ?? ''}`.toLowerCase().includes(` ${needle}`) ? 1 : 2;
  };
  return Object.keys(UNITS).filter((u) => hit(u) < 2).sort((a, b) => hit(a) - hit(b));
}
