// How long the watcher waits before it asks the mode again when the relay
// keeps refusing (`sync_off`): at once the first time, then longer and
// longer, until a sync gets through or the app comes back to the front.

export const REFUSED_WAITS_MS = [0, 5_000, 15_000, 60_000, 300_000];

export function refusedWaits() {
  let tries = 0;
  return {
    /** The wait before this try. */
    next: (): number =>
      REFUSED_WAITS_MS[Math.min(tries++, REFUSED_WAITS_MS.length - 1)] ?? 0,
    reset: (): void => {
      tries = 0;
    },
  };
}
