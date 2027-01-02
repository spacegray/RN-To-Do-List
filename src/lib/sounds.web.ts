import { ALERT_GAIN, ALERTS, EFFECTS, type AlertSound, type Effect, type Tone } from './soundNotes';
import { useUI } from '../store/ui';
import { useSoundCheck } from '../store/soundCheck';

/*
 * Plays the notes in soundNotes.ts with Web Audio. Browsers only allow sound after the first click, tap or key press,
 * so the player starts then, and stays ready for a reminder that comes due later.
 */
export const hasSounds = typeof window !== 'undefined' && 'AudioContext' in window;

type Session = { audioSession?: { type: string } };
let ctx: AudioContext | null = null;
let hushed = false;
let out: { effects: GainNode; alerts: GainNode; meter: AnalyserNode } | null = null;

/** Everything goes through a limiter, so alerts can be loud without distorting, and past a meter for the sound check. */
function wire(ctx: AudioContext) {
  const effects = ctx.createGain();
  const alerts = ctx.createGain();
  const limit = ctx.createDynamicsCompressor();
  const meter = ctx.createAnalyser();
  alerts.gain.value = ALERT_GAIN;
  limit.threshold.value = -6;
  limit.knee.value = 4;
  limit.ratio.value = 12;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  meter.fftSize = 512;
  effects.connect(limit);
  alerts.connect(limit);
  limit.connect(meter).connect(ctx.destination);
  return { effects, alerts, meter };
}

function start() {
  if (hushed) return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      out = wire(ctx);
      ctx.onstatechange = settle;
      session('ambient');
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {}); // iPhones pause it when the app is left
  } catch { /* no sound on this device */ }
}

/** Safari: "ambient" mixes with music and follows the silent switch, but it can't use the microphone. */
function session(type: 'ambient' | 'play-and-record') {
  const s = (navigator as Session).audioSession;
  if (s) try { s.type = type; } catch { /* older Safari */ }
}

if (hasSounds) for (const e of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(e, start, { capture: true, passive: true });

function sing(tones: Tone[], to: 'effects' | 'alerts' = 'effects') {
  if (!ctx || !out) return;
  const bus = out[to];
  const t0 = ctx.currentTime + 0.005;
  for (const { at, f, to: slide, dur, peak, wave = 'sine' } of tones) {
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    const t = t0 + at;
    osc.type = wave;
    osc.frequency.setValueAtTime(f, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
    vol.gain.setValueAtTime(0.0001, t);
    vol.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.008, dur / 4)); // a soft start, so it never clicks
    vol.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(vol).connect(bus);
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

let owed = 0; // a reminder that came due while sound was blocked: ring it if sound comes back before this time
let lastRing: AlertSound | null = null;
let ringUntil = 0;

/** The reminder sound (or `as`, to try one out). True when it was dealt with here, so a notification shouldn't make a sound of its own. */
export function ring(as?: AlertSound): boolean {
  const pick = as ?? useUI.getState().alertSound;
  if (pick === 'off') return true;
  if (!hasSounds) return false;
  if (hushed || ctx?.state !== 'running') {
    // nobody has tapped the page yet, the browser put sound to sleep, or the microphone is on: ring as soon as it can
    if (!as) owed = Date.now() + 120_000;
    start();
    return false;
  }
  // two reminders at once, or the same sample tapped twice, ring once
  if (pick === lastRing && Date.now() < ringUntil) return true;
  const tones = ALERTS[pick] ?? ALERTS.chime;
  lastRing = pick;
  ringUntil = Date.now() + 1000 * Math.max(...tones.map((n) => n.at + n.dur));
  sing(tones, 'alerts');
  return true;
}

/** Sound just came on (or went off): ring what was missed, and tell the sound check. */
function settle() {
  if (ctx?.state === 'running' && !hushed && owed) {
    const late = Date.now() > owed;
    owed = 0;
    if (!late) ring();
  }
  if (useSoundCheck.getState().on) beat();
}

/* The sound check: the alert over and over until it's switched off, so there's time to find the volume. */
let timer: ReturnType<typeof setTimeout> | undefined;
let until = 0;

function beat() {
  clearTimeout(timer);
  if (Date.now() > until) return soundCheck(false);
  const say = hushed ? 'mic' : ctx?.state === 'running' ? 'playing' : 'blocked';
  if (say === 'playing') {
    const pick = useUI.getState().alertSound;
    ringUntil = 0;
    ring(pick === 'off' ? 'chime' : pick);
  }
  useSoundCheck.setState({ say });
  timer = setTimeout(beat, say === 'playing' ? 3000 : 700);
}

export function soundCheck(on: boolean) {
  clearTimeout(timer);
  useSoundCheck.setState({ on, say: 'starting' });
  if (!on) return;
  until = Date.now() + 30_000;
  start();
  timer = setTimeout(beat, ctx?.state === 'running' ? 0 : 400); // the browser takes a moment to switch sound on
}

const wave = typeof window === 'undefined' ? null : new Uint8Array(512);
/** How loud the app is right now, 0 to 1, measured from what it sends to the speakers. */
export function level() {
  if (!out || !wave) return 0;
  out.meter.getByteTimeDomainData(wave);
  let top = 0;
  for (const v of wave) top = Math.max(top, Math.abs(v - 128));
  return Math.min(1, top / 128);
}

/** No sounds while the microphone is listening: it would hear them. */
export function quiet(on: boolean) {
  hushed = on;
  if (!ctx) return;
  session(on ? 'play-and-record' : 'ambient');
  if (on) void ctx.suspend().catch(() => {}); else void ctx.resume().then(settle).catch(() => {});
}
