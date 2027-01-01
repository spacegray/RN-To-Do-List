/* "Plan for me": what's asked before looking for things to do, and adding the one that's picked. Pure functions. */
import { addLine, PLAN, setCell, type NoteForm } from './noteForm.ts';
import { stayName } from './stays.ts';

export type Idea = { name: string; address: string; why: string; /** out of 5 */ rating: number; time: string; /** dollars, empty when it isn't known */ cost: string; link: string };
export const MIN_RATING = 4;
export const SHOWN = 3;

/** The city and the lodging ideas are looked for around; an empty one has to be asked for. */
export const nearWhat = (f: NoteForm) => {
  const s = f.stay?.find((x) => x.a.trim() || x.n.trim());
  return { city: f.a[0]?.trim() ?? '', stay: s ? s.a.trim() || stayName(s) : '' };
};
/** The next three rated 4 stars or more that aren't in the trip yet. */
export function choices(all: Idea[], f: NoteForm, from: number): Idea[] {
  const have = new Set(f.g.flatMap((rows) => rows.map((r) => r[PLAN.plan].trim().toLowerCase())));
  const good = all.filter((i) => i.rating >= MIN_RATING && !have.has(i.name.toLowerCase()));
  return good.length <= SHOWN ? good : Array.from({ length: SHOWN }, (_, n) => good[(from + n) % good.length]);
}
/** Puts the picked idea on a day, in its blank line if it has one. */
export function addIdea(f: NoteForm, g: number, i: Idea): NoteForm {
  let r = f.g[g].findIndex((row) => row.every((v) => !v.trim()));
  let out = f;
  if (r < 0) {
    out = addLine(f, g);
    if (out === f) return f;
    r = out.g[g].length - 1;
  }
  const put = (col: number, v: string) => { out = setCell(out, g, r, col, v); };
  put(PLAN.time, i.time); put(PLAN.plan, i.name); put(PLAN.note, i.address); put(PLAN.cost, i.cost); put(PLAN.link, i.link);
  return out;
}

/** Made-up examples for trying the picker before a real source of places and ratings is connected. */
export const SAMPLES: Idea[] = [
  { name: 'Old town food walk', address: 'Sample Square 1', why: 'Small bites at several stops, an easy first evening.', rating: 4.8, time: '6:00 pm', cost: '45', link: '' },
  { name: 'Morning kayak tour', address: 'Sample Harbor, Pier 2', why: 'Calm water early in the day, suits beginners.', rating: 4.7, time: '9:00 am', cost: '38', link: '' },
  { name: 'Hilltop viewpoint hike', address: 'Sample Trailhead', why: 'Free, about two hours, best near sunset.', rating: 4.6, time: '4:30 pm', cost: '', link: '' },
  { name: 'Local cooking class', address: 'Sample Street 14', why: 'Hands-on, and lunch is what you make.', rating: 4.9, time: '11:00 am', cost: '60', link: '' },
  { name: 'Waterfront bike ride', address: 'Sample Promenade 8', why: 'Flat route with plenty of places to stop.', rating: 4.5, time: '10:00 am', cost: '20', link: '' },
  { name: 'Evening craft market', address: 'Sample Market Hall', why: 'Free to browse, good for a slower night.', rating: 4.4, time: '7:30 pm', cost: '', link: '' },
];
