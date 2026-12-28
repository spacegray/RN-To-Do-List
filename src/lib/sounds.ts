import type { AlertSound, Effect } from './soundNotes';

/** Phone apps: scheduled notifications bring the phone's own sound, and buttons vibrate. The web build uses sounds.web.ts. */
export const hasSounds = false;
export function play(_effect: Effect) {}
/** True when the alert was dealt with here, so a notification shouldn't make a sound of its own. */
export function ring(_as?: AlertSound): boolean { return false; }
export function quiet(_on: boolean) {}
export function soundCheck(_on: boolean) {}
export function level() { return 0; }
