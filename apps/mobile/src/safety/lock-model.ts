// The app lock's rule (app-lock.md, design §8.6), free of React and of the
// device: off by default; on, Pocket is locked from launch (the quick-add
// shortcut's cold start too) and when it comes back after 5 minutes in the
// background, counted on the phone's since-boot clock, which no setting
// moves (a clock that went back all the same counts as long enough). The system prompt
// (fingerprint, or the phone's PIN, pattern or password) opens it; cancelled,
// it stays locked. It gates the screens, never the key: a phone with no
// screen lock any more is let in rather than locked out.
//
// `FLAG_SECURE` is on while locked, and from the moment Pocket goes to the
// background with the lock on, so the recents thumbnail Android takes then
// shows nothing of the budget; back in time, it is cleared again. The
// prompt's own trips to the background (the phone's PIN screen is another
// activity) change nothing.
//
// The prompt opens by itself whenever a lock screen shows with Pocket in
// front: at launch (as soon as Pocket is in front, which it may not be yet
// on the first look), after 5 minutes away, and on coming back to a lock
// screen whose prompt the system cancelled when the person left. A cancel
// while Pocket is in front is the person's _Annuler_: the lock screen stays
// until _Déverrouiller_. The answer and the return can come in either order,
// and the phone's PIN screen cancelled looks like a stay away, only shorter:
// a cancel away counts as the system's only when Pocket stayed away
// `PROMPT_AWAY_MS` after it.

/** 5 minutes away, and Pocket locks again. */
export const LOCK_AFTER_MS = 5 * 60_000;
/** Away this long after a prompt cancelled away, and it opens again on return. */
export const PROMPT_AWAY_MS = 1_000;

export type LockState = "open" | "locked";

export type AppLockDeps = {
  /** Whether the lock is on (read at once: the first frame must know). */
  enabled: () => boolean;
  saveEnabled: (on: boolean) => Promise<void>;
  /** Milliseconds on a clock the phone's settings don't move, deep sleep counted. */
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
  /**
   * The prompt, when a lock screen shows with Pocket in front and hasn't
   * had its prompt yet (launch, 5 minutes away, the system's cancel).
   */
  promptIfOwed(): Promise<void>;
  background(): void;
  foreground(): void;
  setEnabled(on: boolean): Promise<void>;
};

export function createAppLock(deps: AppLockDeps): AppLock {
  let on = deps.enabled();
  let state: LockState = on ? "locked" : "open";
  let awaySince: number | null = null;
  let prompting: Promise<void> | null = null;
  /** Pocket in front (`AppState` "active"); not yet at launch. */
  let inFront = false;
  /** The lock screen shows and its prompt hasn't opened yet. */
  let owed = state === "locked";
  /** When a prompt was cancelled with Pocket away. */
  let cancelledAwayAt: number | null = null;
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

  const lock: AppLock = {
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
      owed = false;
      const cancelled = () => {
        if (!inFront) cancelledAwayAt = deps.now();
      };
      prompting ??= deps
        .authenticate()
        .then((answer) => {
          if (answer !== "cancel") set("open");
          else cancelled();
        }, cancelled)
        .finally(() => {
          prompting = null;
          awaySince = null;
        });
      return prompting;
    },
    promptIfOwed() {
      if (state !== "locked" || !owed || !inFront || prompting) {
        return Promise.resolve();
      }
      return lock.unlock();
    },
    background() {
      inFront = false;
      if (!on || prompting) return;
      awaySince = deps.now();
      if (state === "open") deps.setSecure(true);
    },
    foreground() {
      inFront = true;
      if (cancelledAwayAt !== null) {
        if (deps.now() - cancelledAwayAt >= PROMPT_AWAY_MS) owed = true;
        cancelledAwayAt = null;
      }
      if (!on || prompting || awaySince === null) return;
      const away = deps.now() - awaySince;
      awaySince = null;
      if (state === "locked") return;
      if (away >= LOCK_AFTER_MS || away < 0) {
        state = "locked";
        owed = true;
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
  return lock;
}

/**
 * `AppState`'s changes, as the lock gate passes them on: away, or back in
 * front. Back to a lock screen already showing, its prompt if owed (the
 * launch's when Pocket wasn't in front at first, the system's cancel); a
 * lock that comes on now waits for its window (the gate's effect).
 */
export function lockOnAppState(lock: AppLock, next: string): void {
  if (next === "background") {
    lock.background();
    return;
  }
  if (next !== "active") return;
  const wasLocked = lock.getState() === "locked";
  lock.foreground();
  if (wasLocked) void lock.promptIfOwed();
}
