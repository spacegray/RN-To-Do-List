import { ALERTS, EFFECTS, type AlertSound, type Effect, type Tone } from './soundNotes';
import { useUI } from '../store/ui';

/*
 * Plays the notes in soundNotes.ts with Web Audio. Browsers only allow sound after the first click, tap or key press,
 * so the player starts then, and stays ready for a reminder that comes due later.
 */
export const hasSounds = typeof window !== 'undefined' && 'AudioContext' in window;

type Session = { audioSession?: { type: string } };
let ctx: AudioContext | null = null;
let hushed = false;

function start() {
  if (hushed) return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      session('ambient');
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {}); // iPhones pause it when the app is left
  } catch { /* no sound on this device */ }
}

/** Safari: "ambient" mixes with music and follows the silent switch. */
function session(type: 'ambient' | 'auto') {
  const s = (navigator as Session).audioSession;
  if (s) try { s.type = type; } catch { /* older Safari */ }
}

if (hasSounds) for (const e of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(e, start, { capture: true, passive: true });

function sing(tones: Tone[]) {
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.005;
  for (const { at, f, to, dur, peak, wave = 'sine' } of tones) {
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    const t = t0 + at;
    osc.type = wave;
    osc.frequency.setValueAtTime(f, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    vol.gain.setValueAtTime(0.0001, t);
    vol.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.008, dur / 4)); // a soft start, so it never clicks
    vol.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(vol).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

/** A short sound for something the person just did. */
export function play(effect: Effect) {
  if (!hasSounds || hushed || !useUI.getState().effects) return;
  start();
  // the very first one may arrive a moment before the browser is ready; anything later than that would be out of place
  if (ctx?.state === 'running') sing(EFFECTS[effect]);
  else { const asked = Date.now(); void ctx?.resume().then(() => { if (Date.now() - asked < 300) sing(EFFECTS[effect]); }).catch(() => {}); }
}

let lastRing: AlertSound | null = null;
let ringUntil = 0;

/** The reminder sound (or `as`, to try one out). True when it was dealt with here, so a notification shouldn't make a sound of its own. */
export function ring(as?: AlertSound): boolean {
  const pick = as ?? useUI.getState().alertSound;
  if (pick === 'off') return true;
  if (!hasSounds || hushed) return false;
  if (as) start();
  if (ctx?.state !== 'running') return false;
  // two reminders at once, or the same sample tapped twice, ring once
  if (pick === lastRing && Date.now() < ringUntil) return true;
  const tones = ALERTS[pick] ?? ALERTS.chime;
  lastRing = pick;
  ringUntil = Date.now() + 1000 * Math.max(...tones.map((n) => n.at + n.dur));
  sing(tones);
  return true;
}

/** No sounds while the microphone is listening: it would hear them. */
export function quiet(on: boolean) {
  hushed = on;
  if (!ctx) return;
  session(on ? 'auto' : 'ambient');
  if (on) void ctx.suspend().catch(() => {}); else void ctx.resume().catch(() => {});
}
