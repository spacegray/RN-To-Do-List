/** Voice to text. iOS and Android apps: the keyboard's own microphone does this for now. The web build uses speech.web.ts. */
export type SpeechProblem = 'blocked' | 'off' | 'nothing' | 'offline' | 'failed';
export type SpeechHandlers = {
  /** everything heard since start, and how much of it is settled (the rest may still change) */
  onText: (heard: { settled: string; guess: string }) => void;
  /** listening ended, by itself or by stop() */
  onEnd: (problem: SpeechProblem | null) => void;
};
export const canListen = false;
/** Stops listening at once; words still on their way are ignored. */
export function hush() {}
export function listen(_h: SpeechHandlers): { stop: () => void } { return { stop: () => {} }; }
