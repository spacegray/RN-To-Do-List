/** Joins what the browser heard so far into one line, split into the part that's settled and the part it's still guessing. */
export function readResults(results: { final: boolean; text: string }[]): { settled: string; guess: string } {
  const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
  const firstGuess = results.findIndex((r) => !r.final);
  const cut = firstGuess < 0 ? results.length : firstGuess;
  return { settled: tidy(results.slice(0, cut).map((r) => r.text).join(' ')), guess: tidy(results.slice(cut).map((r) => r.text).join(' ')) };
}

/** Adds spoken words after what's already written, with one space between. */
export function appendSpoken(written: string, spoken: string): string {
  if (!spoken) return written;
  return !written || /\s$/.test(written) ? written + spoken : `${written} ${spoken}`;
}

/** One field's dictation. `hear` and `finish` give the field's whole text, or null once it was dropped. */
export function dictation(hush: () => void) {
  let before = '';
  let now = '';
  let on = false;
  return {
    listening: () => on,
    start: (written: string) => { before = now = written; on = true; },
    hear: ({ settled, guess }: { settled: string; guess: string }) => (on ? (now = appendSpoken(before, appendSpoken(settled, guess))) : null),
    finish: () => { if (!on) return null; on = false; return now; },
    /** ends it at once and ignores words still on their way */
    drop: () => { if (on) { on = false; hush(); } },
  };
}
