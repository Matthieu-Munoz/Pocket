// The app lock's rule (app-lock.md, design §8.6), free of React and of the
// device: off by default; on, Pocket is locked from launch (the quick-add
// shortcut's cold start too) and when it comes back after 5 minutes in the
// background, a clock set back counting as long enough. The system prompt
// (fingerprint, or the phone's PIN, pattern or password) opens it; cancelled,
// it stays locked. It gates the screens, never the key: a phone with no
// screen lock any more is let in rather than locked out.
//
// `FLAG_SECURE` is on while locked, and from the moment Pocket goes to the
// background with the lock on, so the recents thumbnail Android takes then
// shows nothing of the budget; back in time, it is cleared again. The
// prompt's own trips to the background (the phone's PIN screen is another
// activity) change nothing.

/** 5 minutes away, and Pocket locks again. */
export const LOCK_AFTER_MS = 5 * 60_000;

export type LockState = "open" | "locked";

export type AppLockDeps = {
  /** Whether the lock is on (read at once: the first frame must know). */
  enabled: () => boolean;
  saveEnabled: (on: boolean) => Promise<void>;
  /** Wall-clock milliseconds. */
  now: () => number;
  /** The system prompt: `unavailable` when the phone has no screen lock. */
  authenticate: () => Promise<"success" | "cancel" | "unavailable">;
  setSecure: (on: boolean) => void;
};

export type AppLock = {
  getState(): LockState;
  enabled(): boolean;
  subscribe(listener: () => void): () => void;
  /** The system prompt, once at a time; open on success. */
  unlock(): Promise<void>;
  background(): void;
  foreground(): void;
  setEnabled(on: boolean): Promise<void>;
};

export function createAppLock(deps: AppLockDeps): AppLock {
  let on = deps.enabled();
  let state: LockState = on ? "locked" : "open";
  let awaySince: number | null = null;
  let prompting: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of listeners) listener();
  };
  const set = (next: LockState) => {
    if (next === state) return;
    state = next;
    deps.setSecure(next === "locked");
    tell();
  };
  if (state === "locked") deps.setSecure(true);

  return {
    getState: () => state,
    enabled: () => on,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    unlock() {
      if (state !== "locked") return Promise.resolve();
      prompting ??= deps
        .authenticate()
        .then(
          (answer) => {
            if (answer !== "cancel") set("open");
          },
          () => {},
        )
        .finally(() => {
          prompting = null;
          awaySince = null;
        });
      return prompting;
    },
    background() {
      if (!on || prompting) return;
      awaySince = deps.now();
      if (state === "open") deps.setSecure(true);
    },
    foreground() {
      if (!on || prompting || awaySince === null) return;
      const away = deps.now() - awaySince;
      awaySince = null;
      if (state === "locked") return;
      if (away >= LOCK_AFTER_MS || away < 0) {
        state = "locked";
        tell();
      } else {
        deps.setSecure(false);
      }
    },
    async setEnabled(next) {
      await deps.saveEnabled(next);
      on = next;
      awaySince = null;
      if (!next) set("open");
      tell();
    },
  };
}
