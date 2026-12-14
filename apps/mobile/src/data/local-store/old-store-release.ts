// The Phase 6 store in memory, as the sign-out's wipe sees it: the old
// store (data/device.ts) leaves here how to let it go when a migration
// opens it, and the wipe (startup.ts) calls that before it empties
// `pocket.db`, without importing the old store (old-cache-readers.test.ts).
let release: (() => void) | null = null;

/** Called by the old store once a migration made it (data/device.ts). */
export function onOldStoreRelease(fn: () => void): void {
  release = fn;
}

/** Lets the old store in memory go now (nothing if none was opened). */
export function releaseOldStore(): void {
  const fn = release;
  release = null;
  fn?.();
}
