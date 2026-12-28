/*
 * Who's going on a trip, and how each of them gets there. Kept with an itinerary (see noteForm.ts). Pure functions.
 *
 * Email addresses and booking codes are only ever in the boxes, never in the note's text, so an export or a copy of the
 * text can't give them away.
 */

// the database refuses half an emoji (cut by a limit) and control characters
export const whole = (s: string) => s.replace(/[\ud800-\udbff](?![\udc00-\udfff])/g, '').replace(/(^|[^\ud800-\udbff])[\udc00-\udfff]/g, '$1');
export const clean = (s: string, max = 200) => whole(s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').slice(0, max));

export const WAYS = ['Flight', 'Train', 'Bus', 'Car', 'Ferry', 'Other'] as const;
export type Way = (typeof WAYS)[number];
/** `no`: number or company. `way`: from and to. `at`: date and time. `code`: the booking code. */
export type Travel = { w: Way; no: string; way: string; at: string; code: string };
export type Person = { /** name */ n: string; /** email */ e: string; t: Travel | null };
export const MODES = [['me', 'Just me'], ['two', 'Me and a companion'], ['group', 'Group trip']] as const;
export type Mode = (typeof MODES)[number][0];
/** The first person is the note's owner. People stay in the list when "Just me" is picked, in case it was a slip. */
export type Who = { m: Mode; p: Person[] };

export const MAX_PEOPLE = 20;
const MAX = { n: 40, e: 120, no: 40, way: 80, at: 40, code: 40 };

const nobody = (): Person => ({ n: '', e: '', t: null });
export const alone = (): Who => ({ m: 'me', p: [nobody()] });

/** The people who count: one, two or all of them. */
export const going = (w: Who): Person[] => (w.m === 'group' ? w.p : w.p.slice(0, w.m === 'two' ? 2 : 1));
export const personName = (p: Person, i: number) => p.n.trim() || (i ? `Traveler ${i + 1}` : 'Me');

export const setMode = (w: Who, m: Mode): Who => ({ m, p: m !== 'me' && w.p.length < 2 ? [...w.p, nobody()] : w.p });
export const addPerson = (w: Who): Who => (w.p.length >= MAX_PEOPLE ? w : { ...w, p: [...w.p, nobody()] });
/** The owner stays. */
export const removePerson = (w: Who, i: number): Who => (i < 1 ? w : { ...w, p: w.p.filter((_, k) => k !== i) });
export const insertPerson = (w: Who, i: number, p: Person): Who => (w.p.length >= MAX_PEOPLE ? w : { ...w, p: [...w.p.slice(0, i), p, ...w.p.slice(i)] });
export const setPerson = (w: Who, i: number, k: 'n' | 'e', v: string): Who => ({ ...w, p: w.p.map((p, n) => (n === i ? { ...p, [k]: clean(v, MAX[k]) } : p)) });

export const newTravel = (): Travel => ({ w: 'Flight', no: '', way: '', at: '', code: '' });
export const hasTravel = (t: Travel | null): t is Travel => !!t && [t.no, t.way, t.at, t.code].some((v) => v.trim());
export const sameTravel = (a: Travel | null, b: Travel | null) => JSON.stringify(a) === JSON.stringify(b);
const tidy = (t: Travel): Travel => ({ w: t.w, no: clean(t.no, MAX.no), way: clean(t.way, MAX.way), at: clean(t.at, MAX.at), code: clean(t.code, MAX.code) });
/** Gives the same travel to everyone in `who`. */
export const setTravel = (w: Who, who: number[], t: Travel | null): Who => ({ ...w, p: w.p.map((p, n) => (who.includes(n) ? { ...p, t: t && tidy(t) } : p)) });

/** "Flight 214, San Diego to San José, Feb 20 8:15 am". Never the booking code. */
export function travelText(t: Travel): string {
  const no = t.no.trim();
  // "Flight 214" and "Coast line (train)" both say what it is
  const name = !no ? t.w : t.w === 'Other' || no.toLowerCase().includes(t.w.toLowerCase()) ? no : /^[A-Z]{0,3}\s?\d+$/i.test(no) ? `${t.w} ${no}` : `${no} (${t.w.toLowerCase()})`;
  return [name, t.way.trim(), t.at.trim()].filter(Boolean).join(', ');
}

/** The lines about people for the note's text. */
export function whoLines(w: Who | undefined): string[] {
  if (!w) return [];
  const p = going(w);
  return [
    ...(w.m !== 'me' || p[0]?.n.trim() ? [`Who's going: ${p.map(personName).join(', ')}`] : []),
    ...p.flatMap((x, i) => (hasTravel(x.t) ? [`- ${personName(x, i)}: ${travelText(x.t)}`] : [])),
  ];
}

const rec = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
/** People as saved, checked. Null when there are none. */
export function readWho(raw: unknown): Who | null {
  const r = rec(raw);
  const m = MODES.find(([id]) => id === r?.m)?.[0];
  if (!r || !m || !Array.isArray(r.p)) return null;
  const p = r.p.slice(0, MAX_PEOPLE).map((x): Person => {
    const q = rec(x);
    const t = rec(q?.t);
    const w = WAYS.find((y) => y === t?.w);
    return { n: clean(str(q?.n), MAX.n), e: clean(str(q?.e), MAX.e), t: t && w ? tidy({ w, no: str(t.no), way: str(t.way), at: str(t.at), code: str(t.code) }) : null };
  });
  return setMode({ m, p: p.length ? p : [nobody()] }, m);
}
