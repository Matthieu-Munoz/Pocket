// Startup can retire the Phase 6 cache without importing (and opening)
// the old store. A migration may be waiting for its progress or queue
// when a sign-out invalidates the whole attempt, even before a store opens.
let release: (() => Promise<void>) | null = null;
let draining: Promise<void> | null = null;
let generation = 0;

/** Capture before waiting for migration progress. Check again at each handoff. */
export function oldStoreGuard(): () => void {
  const started = generation;
  const busy = draining !== null;
  return () => {
    if (busy || generation !== started)
      throw new Error("migration: old cache released");
  };
}

/** A launch must defer deletion if a migration has already opened the file. */
export function oldStoreInUse(): boolean {
  return release !== null || draining !== null;
}

/** Called by the old store once a migration made it (data/device.ts). */
export function onOldStoreRelease(fn: () => Promise<void>): void {
  release = fn;
}

/**
 * Stop synchronously, then drain SQLite before clearing the file. Hold the
 * barrier through the clear itself. Repeated releases join the same drain.
 */
export function releaseOldStore(clear?: () => Promise<void>): Promise<void> {
  if (draining && !clear) return draining;
  generation++;
  const fn = release;
  release = null;
  // A concurrent launch may fail to delete a busy file. Report that to
  // its caller but still perform the sign-out's own clear afterwards.
  const stopped = draining
    ? draining.catch(() => {})
    : (fn?.() ?? Promise.resolve());
  const done = stopped.then(clear).finally(() => {
    if (draining === done) draining = null;
  });
  draining = done;
  return done;
}
