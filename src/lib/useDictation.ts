import { useEffect, useRef, useState } from 'react';
import { hush } from './speech';
import { dictation } from './speechText';

/**
 * Speaking into a text field: spoken words go after what was there when the microphone was tapped.
 * `onDone` gets the field's text once listening ends by itself or with the Stop button.
 * Call `drop` when the text is saved or typed over, or the browser hands the same words back into the empty field.
 */
export function useDictation(text: string, setText: (t: string) => void, onDone?: (text: string) => void) {
  const [d] = useState(() => dictation(hush));
  const latest = useRef({ text, setText, onDone });
  useEffect(() => { latest.current = { text, setText, onDone }; });
  return {
    listening: d.listening,
    drop: d.drop,
    mic: {
      onStart: () => d.start(latest.current.text),
      onText: (heard: { settled: string; guess: string }) => { const t = d.hear(heard); if (t !== null) latest.current.setText(t); },
      onStop: () => { const t = d.finish(); if (t !== null) latest.current.onDone?.(t); },
    },
  };
}
