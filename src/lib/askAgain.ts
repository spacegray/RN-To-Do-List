/** Asks up to `tries` times, giving up on each try after `ms` so one stuck request can't hold things up. Throws the last error. */
export async function askAgain<T>(ask: (signal: AbortSignal) => Promise<T>, { tries = 3, ms = 2500, rest = 400 } = {}): Promise<T> {
  for (let n = 1; ; n++) {
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        ask(stop.signal),
        new Promise<never>((_, no) => { timer = setTimeout(() => { no(new Error('No answer in time')); stop.abort(); }, ms); }),
      ]);
    } catch (e) {
      if (n >= tries) throw e;
      await new Promise((r) => setTimeout(r, rest * n));
    } finally {
      clearTimeout(timer);
    }
  }
}
