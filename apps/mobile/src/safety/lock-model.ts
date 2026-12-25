// The app lock's rule (app-lock.md, design §8.6), free of React and of the
// device: off by default; on, Pocket is locked from launch (the quick-add
// shortcut's cold start too) and when it comes back after 5 minutes in the
// background, counted on the phone's since-boot clock, which no setting
// moves (a clock that went back all the same counts as long enough). The system prompt
// (fingerprint, or the phone's PIN, pattern or password) opens it; cancelled,
// it stays locked. It gates the screens, never the key: a phone with no
// screen lock any more is let in rather than locked out. A setting that can't
// be read counts as on: the system prompt opens it as ever, and the lock
// screen offers to sign out too (`unread`), so a keystore that stays broken
// shuts nobody out.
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
//
// A success that comes while Pocket is away opens it, and the 5 minutes count
// from then: a longer stay away locks again.
//
// The switch asks before it changes, both ways, with a title of its own: only
// a success changes it (off also goes through on a phone with no screen lock
// any more). Its prompt's trips away lock nothing while it waits for an
// answer. A success starts the 5 minutes again; a cancel after 5 minutes away
// or more locks, since nobody proved who came back.
import { SAFETY_COPY as C } from "./copy";

/** 5 minutes away, and Pocket locks again. */
export const LOCK_AFTER_MS = 5 * 60_000;
/** Away this long after a prompt cancelled away, and it opens again on return. */
export const PROMPT_AWAY_MS = 1_000;

export type LockState = "open" | "locked";

export type AppLockDeps = {
  /** Whether the lock is on (read at once: the first frame must know); `unread` when it can't be told. */
  enabled: () => boolean | "unread";
  saveEnabled: (on: boolean) => Promise<void>;
  /** Milliseconds on a clock the phone's settings don't move, deep sleep counted. */
  now: () => number;
  /** The system prompt, under `title`: `unavailable` when the phone has no screen lock. */
  authenticate: (
    title: string,
  ) => Promise<"success" | "cancel" | "unavailable">;
  setSecure: (on: boolean) => void;
};

export type AppLock = {
  getState(): LockState;
  enabled(): boolean;
  /** Locked by a setting that can't be read. */
  unread(): boolean;
  /** Signed out from the lock screen: nothing is left to lock, and the setting goes. */
  signedOut(): Promise<void>;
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
  /** The switch, after its own prompt: whether it changed. Never rejects. */
  setEnabled(on: boolean): Promise<boolean>;
};

export function createAppLock(deps: AppLockDeps): AppLock {
  const first = deps.enabled();
  let unread = first === "unread";
  let on = first !== false;
  let state: LockState = on ? "locked" : "open";
  let awaySince: number | null = null;
  let prompting: Promise<void> | null = null;
  /** The switch's prompt is open, or its answer is being saved. */
  let changing = false;
  /** Back from 5 minutes away or more while `changing`: a cancel locks. */
  let overdue = false;
  /** Pocket in front (`AppState` "active"); not yet at launch. */
  let inFront = false;
  /** The lock screen shows and its prompt hasn't opened yet. */
  let owed = state === "locked";
  /** Pocket left the front while a prompt was open, and isn't back. */
  let leftDuringPrompt = false;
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
  /** Locks in front, window secured, its prompt owed. */
  const lockNow = () => {
    owed = true;
    set("locked");
  };
  const ask = (title: string) =>
    deps.authenticate(title).catch(() => "cancel" as const);
  const save = (next: boolean) =>
    deps.saveEnabled(next).then(
      () => true,
      () => false,
    );
  /** The switch's prompt, then the save: whether it changed. */
  const change = async (next: boolean): Promise<boolean> => {
    const answer = await ask(next ? C.promptOn : C.promptOff);
    if (answer === "cancel") return false;
    const saved = (answer === "success" || !next) && (await save(next));
    overdue = false;
    if (saved) {
      on = next;
      unread = false;
    }
    // Still away (the PIN screen's answer comes first): the 5 minutes start
    // here, and the window stays secured until Pocket is back.
    awaySince = on && !inFront ? deps.now() : null;
    if (saved && !next) set("open");
    if (state === "open") deps.setSecure(awaySince !== null);
    if (saved) tell();
    return saved;
  };

  const lock: AppLock = {
    getState: () => state,
    enabled: () => on,
    unread: () => unread,
    async signedOut() {
      on = false;
      unread = false;
      owed = false;
      awaySince = null;
      await save(false);
      set("open");
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    unlock() {
      if (state !== "locked" || changing) return Promise.resolve();
      owed = false;
      const cancelled = () => {
        if (!inFront) cancelledAwayAt = deps.now();
      };
      prompting ??= deps
        .authenticate(C.prompt)
        .then((answer) => {
          if (answer === "cancel") {
            cancelled();
            return;
          }
          // Proven: the setting is asked again, and stays on while it can't be read.
          const now = unread ? deps.enabled() : on;
          unread = now === "unread";
          on = now !== false;
          set("open");
          // Still away: the 5 minutes start here, and the window stays
          // secured until Pocket is back.
          if (!leftDuringPrompt) return;
          awaySince = deps.now();
          deps.setSecure(true);
        }, cancelled)
        .finally(() => {
          prompting = null;
        });
      awaySince = null;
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
      if (prompting) leftDuringPrompt = true;
      if (!on || prompting) return;
      awaySince = deps.now();
      if (state === "open") deps.setSecure(true);
    },
    foreground() {
      inFront = true;
      leftDuringPrompt = false;
      if (cancelledAwayAt !== null) {
        if (deps.now() - cancelledAwayAt >= PROMPT_AWAY_MS) owed = true;
        cancelledAwayAt = null;
      }
      if (!on || prompting || awaySince === null) return;
      const away = deps.now() - awaySince;
      awaySince = null;
      if (state === "locked") return;
      if (away < LOCK_AFTER_MS && away >= 0) deps.setSecure(false);
      // The switch's prompt hasn't answered yet: its answer decides.
      else if (changing) overdue = true;
      else lockNow();
    },
    async setEnabled(next) {
      if (next === on || changing || prompting) return false;
      changing = true;
      overdue = false;
      try {
        return await change(next);
      } finally {
        // First: the gate asks for the lock screen's prompt as soon as it
        // hears of the lock, and `unlock` asks nothing while `changing`.
        changing = false;
        if (overdue) lockNow();
      }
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
