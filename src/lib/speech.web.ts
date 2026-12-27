import type { SpeechHandlers, SpeechProblem } from './speech';
import { readResults } from './speechText';
import { quiet } from './sounds';

/**
 * Voice to text with the browser's own speech recognition (Chrome, Edge, Safari). The browser may send the audio to its
 * maker, Google or Apple, to turn it into words; this app never receives or stores any audio.
 */
type Result = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const w = (typeof window === 'undefined' ? {} : window) as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
const Maker = w.SpeechRecognition ?? w.webkitSpeechRecognition;

export const canListen = !!Maker;

const PROBLEM: Record<string, SpeechProblem | null> = {
  'not-allowed': 'blocked', 'service-not-allowed': 'blocked', 'audio-capture': 'blocked', 'no-speech': 'nothing', network: 'offline', aborted: null,
};

let current: { stop: () => void; drop: () => void } | null = null;

/** Stops listening at once; words still on their way are ignored. */
export function hush() { current?.drop(); }

export function listen({ onText, onEnd }: SpeechHandlers): { stop: () => void } {
  current?.stop(); // one microphone at a time
  const r = new Maker!();
  r.lang = navigator.language || 'en-US';
  r.interimResults = true;
  // Android Chrome repeats itself when it keeps listening, so there it stops after each sentence
  r.continuous = !/Android/i.test(navigator.userAgent);
  let problem: SpeechProblem | null = null;
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    if (current === self) current = null;
    quiet(!!current);
    onEnd(problem);
  };
  r.onresult = (e) => { if (!over) onText(readResults(Array.from(e.results, (x) => ({ final: x.isFinal, text: x[0].transcript })))); };
  r.onerror = (e) => { problem = e.error in PROBLEM ? PROBLEM[e.error] : 'failed'; };
  r.onend = end;
  const self = { stop: () => { r.stop(); setTimeout(end, 1200); }, drop: () => { end(); r.abort(); } }; // some browsers never report the end
  current = self;
  quiet(true);
  try { r.start(); } catch { problem = 'failed'; setTimeout(end, 0); }
  return self;
}
