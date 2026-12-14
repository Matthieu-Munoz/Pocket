// Automatic entries on the phone (design §5.3, `automatic.materialize`):
// the store logs the ones due when it opens, when the day changes, and after
// each complete pull (another device's plan may have made one due). The
// command is deterministic, so two devices' entries are the same records.
// Pure of React and native modules: the root layout starts it.
import type { IsoDate } from "@pocket/shared";

/** What the watcher reads of the store and its sync. */
export type AutomaticSource = {
  /** True once the store is open. */
  ready(): boolean;
  /** The last complete pull, null before one. */
  lastSyncedAt(): string | null;
  subscribe(listener: () => void): () => void;
};

/**
 * Runs `materialize` once the store is ready, then again whenever the day
 * or the last complete pull changes. Never two at once: a change while one
 * runs runs it once more after. Returns the unsubscribe.
 */
export function watchAutomatic(
  source: AutomaticSource,
  today: () => IsoDate,
  materialize: () => Promise<unknown>,
): () => void {
  let seen: string | null = null;
  let running = false;
  let again = false;
  const check = () => {
    if (!source.ready()) {
      seen = null;
      return;
    }
    const key = `${today()}|${source.lastSyncedAt() ?? ""}`;
    if (key === seen) return;
    seen = key;
    if (running) {
      again = true;
      return;
    }
    running = true;
    void materialize()
      .catch(() => {
        // Logged again at the next change; a refusal never breaks the app.
      })
      .finally(() => {
        running = false;
        if (again) {
          again = false;
          seen = null;
          check();
        }
      });
  };
  const unsubscribe = source.subscribe(check);
  check();
  return unsubscribe;
}
