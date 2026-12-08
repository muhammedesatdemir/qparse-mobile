/** `work`, or `fallback` as soon as the signal aborts: a cancelled wait must not keep the repair lock. */
export function unlessAborted<T, F>(work: Promise<T>, signal: AbortSignal | undefined, fallback: F): Promise<T | F> {
  if (!signal) return work;
  return new Promise<T | F>((resolve, reject) => {
    const abort = () => resolve(fallback);
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort);
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}
