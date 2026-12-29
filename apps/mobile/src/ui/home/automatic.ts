// Automatic entries on the phone (design §5.3, `automatic.materialize`):
// the store logs the ones due when it opens, when the day changes, after
// each complete pull (another device's plan may have made one due) and when
// setup ends (the command logs nothing before). The day is also checked by a
// timer at the next midnight in Paris on the corrected clock (the one
// `deviceToday()` reads), so a phone left open overnight with nothing syncing
// logs the new day's entries. The command is deterministic, so two devices'
// entries are the same records.
// Pure of React and native modules: the root layout starts it.
import { type IsoDate, POCKET_TIME_ZONE } from "@pocket/shared";
import { correctedNow } from "@/data/today";

/** The longest the day timer waits before it looks again (a clock or DST change). */
const LOOK_AGAIN_MS = 3_600_000;
/** Past midnight by this much, so the new day has begun when it fires. */
const PAST_MIDNIGHT_MS = 1_000;

const parisClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: POCKET_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/**
 * How long until just after the next midnight in Paris, an hour at most:
 * a timer set across a DST change or a clock change looks again in time.
 */
export function msToNextDay(now: Date): number {
  const part = (type: string) =>
    Number(parisClock.formatToParts(now).find((p) => p.type === type)?.value);
  const sinceMidnight =
    ((part("hour") * 60 + part("minute")) * 60 + part("second")) * 1000 +
    now.getUTCMilliseconds();
  const left = 86_400_000 - sinceMidnight + PAST_MIDNIGHT_MS;
  return Math.min(left, LOOK_AGAIN_MS);
}

/** Calls `fire` at the next day's start (or sooner); returns the cancel. */
export type NextDayTimer = (fire: () => void) => () => void;

/** The device's day timer (`setTimeout` to `msToNextDay` on the corrected clock). */
export const nextDayTimer: NextDayTimer = (fire) => {
  const handle = setTimeout(fire, msToNextDay(correctedNow()));
  return () => clearTimeout(handle);
};

/** What the watcher reads of the store and its sync. */
export type AutomaticSource = {
  /** True once the store is open. */
  ready(): boolean;
  /** A pending pull can still correct the date after a phone restart. */
  syncing(): boolean;
  /** The last complete pull, null before one. */
  lastSyncedAt(): string | null;
  /** Includes local-only imports with no sync timestamp. */
  receivedPlanVersion?(): number;
  /** Setup's end makes the lines kept in its last step due, offline too. */
  setupDone?(): boolean;
  subscribe(listener: () => void): () => void;
};

/**
 * Runs `materialize` once the store is ready, then again whenever the day,
 * the last complete pull or setup's end changes: they are looked at on each
 * change and on `nextDay`'s timer. Never two at once: a change while one runs
 * runs it once more after. Returns the unsubscribe (the timer stops too).
 */
export function watchAutomatic(
  source: AutomaticSource,
  today: () => IsoDate,
  materialize: () => Promise<unknown>,
  nextDay?: NextDayTimer,
): () => void {
  let seen: string | null = null;
  let running = false;
  let again = false;
  const check = () => {
    if (!source.ready()) {
      seen = null;
      return;
    }
    // Keep the last completed key. Do not mark the unchecked day seen.
    if (source.syncing()) return;
    const key = `${today()}|${source.lastSyncedAt() ?? ""}|${source.receivedPlanVersion?.() ?? 0}|${source.setupDone?.() ?? true}`;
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
  let cancelTimer: () => void = () => {};
  const arm = () => {
    if (!nextDay) return;
    cancelTimer = nextDay(() => {
      check();
      arm();
    });
  };
  check();
  arm();
  return () => {
    unsubscribe();
    cancelTimer();
  };
}
