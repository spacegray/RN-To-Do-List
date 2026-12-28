/*
 * What an invited person gets: a copy of an itinerary or a split bill, without anyone's email or booking code. The app
 * makes it and the server checks it again before keeping it. No imports, so both can use this file.
 */
export type CopyPlan = { id: string; time: string; plan: string; note: string; cost: string; link: string; page: string; image: string };
export type CopyStay = { id: string; name: string; type: string; address: string; link: string; image: string; at: [number, number] | null; near: boolean; photo: string };
export type CopyBill = { rows: { name: string; pays: string }[]; sums: [string, string][]; way: string; to: string; link: string };
export type Copy = {
  v: 1; kind: 'trip' | 'bill'; title: string; host: string; where: string; dates: string; say: string;
  who: { name: string; travel: string }[]; stays: CopyStay[]; days: { photo: string; plans: CopyPlan[] }[]; total: string;
  photo: string; gallery: string[]; bill: CopyBill | null;
};
export type Reply = { id: string; spot: string; about: string; body: string; emoji: string; by: string; mine: boolean; at: string };
export const EMOJI = ['👍', '❤️', '🎉', '😂', '🤔'] as const;
export const MAX_COMMENT = 500;
export const MAX_GUESTS = 20;

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const rec = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
/** No control characters and no half emoji, which the database refuses. */
export const words = (v: unknown, max: number, lines = false): string => (typeof v !== 'string' ? '' : v
  .replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]+/g : /[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').slice(0, max)
  .replace(/[\ud800-\udbff](?![\udc00-\udfff])/g, '').replace(/(^|[^\ud800-\udbff])[\udc00-\udfff]/g, '$1').trim());
/** Only web links; a bill's may also be a payment app's own. */
export const webLink = (v: unknown, max = 1000): string => {
  if (typeof v !== 'string' || v.length > max) return '';
  try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''; } catch { return ''; }
};
const picture = (v: unknown) => { const u = webLink(v); return u.startsWith('https:') ? u : ''; };
const photo = (v: unknown) => (typeof v === 'string' && ID.test(v) ? v : '');
export const isSpot = (v: unknown): v is string => typeof v === 'string' && /^(all|say|d\d{1,3}|[ps]-[a-z0-9-]{1,40})$/.test(v);

export function readCopy(raw: unknown): Copy | null {
  const r = rec(raw);
  if (r.v !== 1 || (r.kind !== 'trip' && r.kind !== 'bill')) return null;
  const trip = r.kind === 'trip';
  const b = rec(r.bill);
  let room = 100;
  return {
    v: 1, kind: r.kind, title: words(r.title, 120), host: words(r.host, 40), where: words(r.where, 200), dates: words(r.dates, 200), say: words(r.say, 600, true),
    who: list(r.who, MAX_GUESTS).map(rec).map((x) => ({ name: words(x.name, 40), travel: words(x.travel, 240) })),
    stays: list(r.stays, 8).map(rec).map((x) => {
      const at = list(x.at, 2);
      const ok = at.length === 2 && at.every((n) => typeof n === 'number' && Number.isFinite(n)) && Math.abs(at[0] as number) <= 85 && Math.abs(at[1] as number) <= 180;
      return { id: isSpot(x.id) ? x.id : 's-0', name: words(x.name, 120), type: words(x.type, 30), address: words(x.address, 200), link: webLink(x.link), image: picture(x.image), at: ok ? (at as [number, number]) : null, near: !!x.near, photo: photo(x.photo) };
    }),
    days: list(r.days, 100).map(rec).map((d) => ({
      photo: photo(d.photo),
      plans: list(d.plans, 100).map(rec).filter(() => room-- > 0).map((x) => ({ id: isSpot(x.id) ? x.id : 'p-0', time: words(x.time, 60), plan: words(x.plan, 200), note: words(x.note, 200), cost: words(x.cost, 24), link: webLink(x.link), page: words(x.page, 120), image: picture(x.image) })),
    })),
    total: words(r.total, 24), photo: photo(r.photo), gallery: list(r.gallery, 10).map(photo).filter(Boolean),
    bill: trip ? null : {
      rows: list(b.rows, 100).map(rec).map((x) => ({ name: words(x.name, 200), pays: words(x.pays, 24) })),
      sums: list(b.sums, 10).map((x) => list(x, 2)).map((x): [string, string] => [words(x[0], 60), words(x[1], 24)]),
      way: words(b.way, 30), to: words(b.to, 200), link: /^sms:/.test(String(b.link)) ? '' : webLink(b.link),
    },
  };
}
/** Every photo in a copy, for making links to them. */
export const photosIn = (c: Copy): string[] => [...new Set([c.photo, ...c.stays.map((s) => s.photo), ...c.days.map((d) => d.photo), ...c.gallery].filter(Boolean))];

const EMAIL = /^[^\s@,;<>"]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
export const isEmail = (v: unknown): v is string => typeof v === 'string' && v.length <= 120 && EMAIL.test(v);
export type Guest = { row: number; name: string; email: string };
/** The people to invite. `row` is their place in the doc, for showing a friend their own share of a bill. */
export function readGuests(raw: unknown): Guest[] {
  const seen = new Set<number>();
  return list(raw, MAX_GUESTS).map(rec).flatMap((x) => {
    const row = x.row;
    if (typeof row !== 'number' || !Number.isInteger(row) || row < 1 || row > 100 || seen.has(row)) return [];
    seen.add(row);
    const email = words(x.email, 120).toLowerCase();
    return [{ row, name: words(x.name, 40) || `Guest ${row}`, email: isEmail(email) ? email : '' }];
  });
}
