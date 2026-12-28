import { useCallback } from 'react';
import type { HostInstance } from 'react-native';
import type { Tab } from '../store/ui';

/**
 * The "?" walkthrough. Components register the views a step points at with
 * useTourTarget('key'); the overlay measures that view on screen and draws a
 * highlight ring around it, so the tour stays correct at any screen size.
 */
const targets = new Map<string, HostInstance>();

export function useTourTarget(key: string) {
  return useCallback((node: HostInstance | null) => {
    if (node) targets.set(key, node); else targets.delete(key);
  }, [key]);
}

export type Rect = { x: number; y: number; width: number; height: number };

export function measureTarget(key: string): Promise<Rect | null> {
  const node = targets.get(key);
  if (!node) return Promise.resolve(null);
  return new Promise((resolve) => {
    node.measureInWindow((x, y, width, height) => resolve(width || height ? { x, y, width, height } : null));
  });
}

/** `or` is pointed at instead when the first target isn't on the screen. */
export type TourStep = { target: string; or?: string; title: string; body: string; tech: string };

export const tourSteps: Record<Tab | 'global', TourStep[]> = {
  global: [
    {
      target: 'tabs', title: 'Four tools, one place',
      body: 'Tasks, Calc, Notes and Docs sit side by side, so a sum can become a note in a tap.',
      tech: 'Each tool has its own Zustand store, saved to the device with AsyncStorage (localStorage on the web). Everything works offline.',
    },
    {
      target: 'theme', title: 'Light and dark',
      body: 'Switch themes here (on a phone, they are behind the ··· button). The first time you open the app, it follows your device setting.',
      tech: 'Colors come from design tokens. The Theme button recolors the buttons, keys and headings too, and text switches between dark and light to stay readable. The switch plays a circular reveal on the UI thread with Reanimated, then swaps the palette.',
    },
    {
      target: 'theme', title: 'Sounds',
      body: 'Finishing a task, adding one and calculator keys make small sounds, and reminders ring. Open Site Themes to pick the alert, run a sound check or turn sounds off.',
      tech: 'Nothing is downloaded: each sound is a few notes (lib/soundNotes.ts, unit tested) played with the Web Audio API.',
    },
    {
      target: 'theme', title: 'Mission Control',
      body: 'The small glass tab on the side of the screen opens your next task, sound switches and shortcuts. Drag it anywhere: it sticks to the nearer side. To hide it, open Site Themes.',
      tech: 'The glass is a CSS backdrop filter with a tint over it. Position and drag run on the UI thread, and where it lands is worked out by lib/glance.ts, unit tested.',
    },
  ],
  tasks: [
    {
      target: 'tasks.composer', title: 'Type it like you say it',
      body: 'Try "Call mom tomorrow 5pm #family !". The app finds the time, the tag and the priority, and previews them before you add the task.',
      tech: 'A small parser (lib/parseTask.ts, unit tested) reads dates, 12 and 24 hour times, #tags and "!" for high priority. A time with a due date also schedules a notification.',
    },
    {
      target: 'tasks.progress', title: 'Progress at a glance',
      body: 'The bar and the headline update as you check tasks off.',
      tech: 'The bar width is a spring animation driven by a value derived from the store, so it never re-renders the list.',
    },
    {
      target: 'tasks.filters', title: 'Filters',
      body: '"Today" shows open tasks due today or overdue. "Done" shows what you finished.',
      tech: 'Filtering and sorting are pure selector functions: open first, then priority, then due time.',
    },
    {
      target: 'tasks.first', title: 'Check, edit, swipe',
      body: 'Tap the box to complete a task, and the dot to change its priority. On a phone, tap the text to rename, move or delete it. Swiping left also deletes, with Undo.',
      tech: 'Swipe uses a Gesture Handler pan gesture with a spring. Rows enter, leave and reorder with Reanimated layout animations.',
    },
  ],
  calc: [
    {
      target: 'calc.display', title: 'A calculator with a tape',
      body: 'Each answer is added to the tape above the display, so you can see how you got there.',
      tech: 'The engine is a pure reducer (lib/calc.ts) with operator precedence and no eval(). Floating point noise is rounded, so 0.1 + 0.2 shows 0.3.',
    },
    {
      target: 'calc.mode', title: 'Convert money',
      body: 'Switch to Currency, pick two currencies and type an amount. Sums work too: 120 × 3 converts as you type.',
      tech: 'Daily rates come from Frankfurter, a free service that collects them from central banks. They are saved on the device, so the converter works offline with the last ones.',
    },
    {
      target: 'calc.save', title: 'Save to a note',
      body: '"Save result" saves the last line. "Save tape" saves every step. Either opens a new note where you can write underneath.',
      tech: 'The tape is structured data, not text, so notes show it as a formatted block.',
    },
    {
      target: 'calc.undo', title: 'Undo, step by step',
      body: 'Undo rewinds one key press at a time, even after "=".',
      tech: 'Every key press pushes a snapshot onto an undo stack (60 steps). Undo pops the last one.',
    },
    {
      target: 'calc.keys', title: 'Keys, or your keyboard',
      body: 'On a computer you can type numbers, + − * /, Enter, Backspace and Esc.',
      tech: 'Percent works like a desk calculator: 200 + 10 % gives 220.',
    },
  ],
  notes: [
    {
      target: 'notes.new', title: 'Notes and reminders',
      body: 'Write a note on ruled paper. Pinned notes stay at the top. Templates, like a trip budget, are kept in Docs.',
      tech: 'Notes are sorted by pin, then by last edit. An empty new note is discarded when you close it.',
    },
    {
      target: 'notes.search', title: 'Search',
      body: 'Finds words in titles, notes and saved calculations.',
      tech: 'Search is case and accent insensitive.',
    },
    {
      target: 'notes.first', title: 'Set a reminder',
      body: 'Open a note to add a reminder: in an hour, tonight or tomorrow morning.',
      tech: 'On a phone, reminders are local notifications. On the web, the app shows a banner and a browser notification while the tab is open.',
    },
  ],
  docs: [
    {
      target: 'docs.stack', or: 'docs.new', title: 'Start from a template',
      body: 'A doc is a sheet with the boxes already set up. Pick a template and fill in what you know. The money ones add up the totals for you.',
      tech: 'Totals are pure functions (lib/noteForm.ts, unit tested) that add up whole cents, so there are no rounding surprises.',
    },
    {
      target: 'docs.trip', or: 'docs.new', title: 'Going somewhere?',
      body: "Make a Trip itinerary: who's going, how they get there, and the plan for each day with costs, links and photos. Split trip costs turns it into a bill, and a Trip budget compares planned with spent.",
      tech: 'Each section holds one photo and the rest go to a gallery. Emails and booking codes stay out of exports.',
    },
    {
      target: 'docs.money', or: 'docs.new', title: 'Keeping track of money?',
      body: 'Split a bill works out who owes what, with tax and tip. Basic expenses suits a project or a work trip. Home expenses covers income, bills and savings for the month.',
      tech: 'These start in the Finance folder. Bills can be split evenly, by percentage or by what each person ordered.',
    },
    {
      target: 'docs.list', or: 'docs.stack', title: 'Find it again here',
      body: 'Docs you make are saved in this tab. Give each one a title, choose its folder, add photos, or export it as a PDF.',
      tech: 'A locked doc moves to Notes until you unlock it, because what kind of doc it is gets encrypted too.',
    },
  ],
};

/** The other tabs' walkthroughs say what Docs is for; its own goes through it properly. */
const aboutDocs: TourStep = {
  target: 'tabs.docs', title: 'Make a doc',
  body: 'Docs has ready-made templates. Planning a trip? Try a Trip itinerary and a Trip budget. Sharing dinner? Split a bill. For the month, try Home expenses.',
  tech: 'Docs and Notes share one store. A doc is a note that carries a filled-in template, so photos, folders, locks and sync work the same way.',
};

export const stepsFor = (tab: Tab) => [...tourSteps[tab], ...(tab === 'docs' ? [] : [aboutDocs]), ...tourSteps.global];
