import { useCallback } from 'react';
import type { HostInstance } from 'react-native';
import type { Tab } from '../store/ui';

/**
 * The "?" walkthrough. Components register the views a step points at with
 * useTourTarget('key'); the overlay measures that view on screen and draws a
 * highlight ring around it, so the tour stays correct at any screen size.
 * A step whose view isn't on the page is left out.
 */
const targets = new Map<string, HostInstance>();

export function useTourTarget(key: string) {
  return useCallback((node: HostInstance | null) => {
    if (node) targets.set(key, node); else targets.delete(key);
  }, [key]);
}

export type Rect = { x: number; y: number; width: number; height: number };

/** The view as an element, on the web. */
const element = (key: string) => {
  const node = targets.get(key) as unknown as HTMLElement | undefined;
  return typeof document !== 'undefined' && typeof node?.scrollIntoView === 'function' ? node : null;
};

export function measureTarget(key: string): Promise<Rect | null> {
  const node = targets.get(key);
  if (!node) return Promise.resolve(null);
  return new Promise((resolve) => {
    node.measureInWindow((x, y, width, height) => resolve(width && height ? { x, y, width, height } : null));
  });
}
/** Scrolls the page to it, when it's further down. */
export const showTarget = (key: string) => element(key)?.scrollIntoView({ block: 'nearest' });

/** Nothing (a doc, a sheet, the landing) is in front of it, and nobody is in the middle of typing. */
export function inTheOpen(key: string): boolean {
  if (typeof document === 'undefined') return targets.has(key);
  const node = element(key);
  if (!node) return false;
  const typing = document.activeElement as HTMLInputElement | null;
  if (typing?.isContentEditable || (/^(INPUT|TEXTAREA)$/.test(typing?.tagName ?? '') && typing?.value)) return false;
  const r = node.getBoundingClientRect();
  const front = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return !!r.width && !!front && (node.contains(front) || front.contains(node));
}

export type TourStep = { target: string; title: string; body: string };
/** Every page with a walkthrough of its own. */
export type TourPlace = Tab | 'home' | 'calendar';
export const placeOf = (s: { home: boolean; calendar: unknown; tab: Tab }): TourPlace => (s.home ? 'home' : s.tab === 'tasks' && s.calendar ? 'calendar' : s.tab);

/** The other tabs' walkthroughs say what Docs is for; its own goes through it properly. */
const aboutDocs: TourStep = { target: 'tabs.docs', title: 'Make a doc', body: 'Plan a trip, split a bill or track expenses with a ready-made template.' };

export const tourSteps: Record<TourPlace, TourStep[]> = {
  home: [
    { target: 'home.actions', title: 'Start here', body: 'Open your tasks, calendar, calculator, notes or docs.' },
    { target: 'home.quicks', title: 'Quick starts', body: 'One tap starts a trip plan, a list or a bill to split.' },
    { target: 'home.shelf', title: 'Your shelf', body: 'Your lists, recent docs and upcoming trips.' },
    { target: 'home.week', title: 'Your week', body: "What's due over the next seven days." },
    { target: 'home.peeks', title: 'Shelf and week', body: "Open your lists, or see what's due this week." },
    { target: 'look', title: 'Make it yours', body: 'Change the style, colors and sounds.' },
    { target: 'theme', title: 'Light or dark', body: 'Switch any time.' },
    { target: 'more', title: 'More tools', body: 'Dark mode, the screen saver and this walkthrough are in here.' },
    { target: 'mission', title: 'Mission Control', body: 'See your next task and quick switches. Drag it to either side.' },
  ],
  tasks: [
    { target: 'tasks.composer', title: 'Add a task', body: 'Type it the way you say it, like "Call mom tomorrow 5pm". The date and time fill in for you.' },
    { target: 'tasks.first', title: 'Finish or change it', body: 'Tick the box when it\'s done. Tap the text to see or change the details.' },
    { target: 'tasks.filters', title: 'Find what matters', body: "Show only today's tasks or finished ones. Smart puts the most urgent first." },
    { target: 'tasks.calendar', title: 'See it on a calendar', body: 'View your tasks by month or week.' },
    aboutDocs,
  ],
  calendar: [
    { target: 'calendar.days', title: 'Pick a day', body: 'Open a day to see its tasks or add one. Drag a task to move it to another day.' },
    { target: 'calendar.views', title: 'Month or week', body: 'Week gives each day more room.' },
    { target: 'calendar.sync', title: 'Google Calendar', body: 'See your Google events here, and send your tasks there.' },
  ],
  calc: [
    { target: 'calc.mode', title: 'Three tools in one', body: 'Switch to Currency for money, or Units for miles, pounds, cups and more.' },
    { target: 'calc.display', title: 'Check your steps', body: 'Answers stay above the display. Open Tape to use one again.' },
    { target: 'calc.money', title: 'Convert money', body: 'Pick two currencies, then type an amount or a sum like 120 × 3.' },
    { target: 'calc.units', title: 'Convert units', body: 'Tap a unit to change it. Length, weight, volume, temperature, area and speed.' },
    { target: 'calc.save', title: 'Keep the answer', body: 'Save it to a new note.' },
    { target: 'calc.tip', title: 'Tip and split', body: 'Add a tip, divide it up, or turn it into a bill to share.' },
    { target: 'calc.price', title: 'Discount and tax', body: 'See what you pay after a discount and sales tax.' },
    { target: 'calc.undo', title: 'Undo', body: 'Take back one key at a time, even after =.' },
    aboutDocs,
  ],
  notes: [
    { target: 'notes.new', title: 'Write a note', body: 'It saves as you type.' },
    { target: 'notes.search', title: 'Search', body: 'Find words in titles, notes and saved sums.' },
    { target: 'notes.folders', title: 'Folders', body: 'Keep Finance, Travel and Personal notes apart.' },
    { target: 'notes.first', title: 'Open a note', body: 'Edit it, set a reminder or lock it.' },
    aboutDocs,
  ],
  docs: [
    // nothing saved yet: the stack of templates
    { target: 'docs.trip', title: 'Plan a trip', body: 'Trip itinerary holds your days, places, costs and photos. Trip budget compares planned with spent.' },
    { target: 'docs.money', title: 'Track money', body: 'Split a bill shows who owes what. Basic expenses and Home expenses add up for you.' },
    // saved docs
    { target: 'docs.new', title: 'Make another doc', body: 'Choose a blank sheet, Trip itinerary, Trip budget, Split a bill, Basic expenses or Home expenses.' },
    { target: 'docs.search', title: 'Search', body: 'Find a doc by its title or what\'s in it.' },
    { target: 'docs.folders', title: 'Folders', body: 'Keep Finance, Travel and Personal docs apart.' },
    { target: 'docs.first', title: 'Open a doc', body: 'Fill it in, rename it, or export it as a PDF.' },
  ],
};

/** The page's steps, without the ones that point at something it isn't showing. */
export async function stepsOn(place: TourPlace): Promise<TourStep[]> {
  const there = await Promise.all(tourSteps[place].map((s) => measureTarget(s.target)));
  return tourSteps[place].filter((_, i) => there[i]);
}
