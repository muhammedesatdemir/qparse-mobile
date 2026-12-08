/**
 * App-wide single-flight lock for repair work (including the ad before it). Module level on purpose: leaving the
 * screen and coming back must not allow a second run while the first is still going.
 */
let busy = false;

/** Runs `task` unless another one is running; returns `false` when it was refused. */
export async function singleFlight(task: () => Promise<void>): Promise<boolean> {
  if (busy) return false;
  busy = true; // set before the first await, so two taps in the same frame cannot both pass
  try {
    await task();
    return true;
  } finally {
    busy = false;
  }
}
