/*
 * Every sound in the app, written as notes and played by the browser itself (sounds.web.ts):
 * nothing to download, nothing to license. Kept apart from the player so it can be tested.
 */

/** One tone: starts `at` seconds in, at `f` hertz (sliding to `to`), and fades out over `dur`. `peak` is its loudness, 0 to 1. */
export type Tone = { at: number; f: number; to?: number; dur: number; peak: number; wave?: 'sine' | 'triangle' };

export type Effect = 'tap' | 'equals' | 'add' | 'done' | 'allDone' | 'undo' | 'remove' | 'drop';
export type AlertSound = 'chime' | 'bell' | 'marimba' | 'off';

export const EFFECTS: Record<Effect, Tone[]> = {
  tap: [{ at: 0, f: 620, to: 480, dur: 0.045, peak: 0.1, wave: 'triangle' }],
  equals: [{ at: 0, f: 587, dur: 0.1, peak: 0.13 }, { at: 0.06, f: 880, dur: 0.18, peak: 0.13 }],
  add: [{ at: 0, f: 440, to: 660, dur: 0.12, peak: 0.16 }],
  done: [{ at: 0, f: 659, dur: 0.14, peak: 0.16 }, { at: 0.08, f: 988, dur: 0.3, peak: 0.17 }],
  allDone: [
    { at: 0, f: 523, dur: 0.18, peak: 0.15 }, { at: 0.09, f: 659, dur: 0.18, peak: 0.15 },
    { at: 0.18, f: 784, dur: 0.2, peak: 0.16 }, { at: 0.27, f: 1047, dur: 0.55, peak: 0.18 },
  ],
  undo: [{ at: 0, f: 587, to: 440, dur: 0.14, peak: 0.13 }],
  remove: [{ at: 0, f: 330, to: 165, dur: 0.18, peak: 0.18, wave: 'triangle' }],
  drop: [{ at: 0, f: 294, to: 220, dur: 0.09, peak: 0.2, wave: 'triangle' }],
};

const strike = (at: number, f: number, dur: number, peak: number): Tone[] => [
  { at, f, dur, peak }, { at, f: f * 2.76, dur: dur * 0.4, peak: peak * 0.3 }, // the overtone that makes it sound like metal
];
const block = (at: number, f: number): Tone[] => [{ at, f, dur: 0.32, peak: 0.27 }, { at, f: f * 4, dur: 0.07, peak: 0.08 }];

/** How much louder alerts are than the notes say; a limiter in the player keeps that from distorting. */
export const ALERT_GAIN = 2.4;

/** Reminders play longer and louder than effects, so they can be heard from across a room. */
export const ALERTS: Record<Exclude<AlertSound, 'off'>, Tone[]> = {
  chime: [0, 1.1].flatMap((t): Tone[] => [
    { at: t, f: 784, dur: 0.5, peak: 0.28 }, { at: t + 0.18, f: 1047, dur: 0.5, peak: 0.28 }, { at: t + 0.36, f: 1319, dur: 0.8, peak: 0.28 },
  ]),
  bell: [...strike(0, 880, 1.3, 0.32), ...strike(0.9, 880, 1.5, 0.32)],
  marimba: [0, 0.95].flatMap((t) => [...block(t, 523), ...block(t + 0.14, 659), ...block(t + 0.28, 784), ...block(t + 0.5, 659)]),
};

export const ALERT_NAMES: { key: AlertSound; label: string }[] = [
  { key: 'chime', label: 'Chime' }, { key: 'bell', label: 'Bell' }, { key: 'marimba', label: 'Marimba' }, { key: 'off', label: 'Off' },
];

/** What the settings row says about both kinds of sound at once. */
export function soundSummary(effects: boolean, alert: AlertSound) {
  const name = ALERT_NAMES.find((a) => a.key === alert)?.label ?? 'Chime';
  if (alert === 'off') return effects ? 'Effects only' : 'Off';
  return effects ? name : `${name} only`;
}
