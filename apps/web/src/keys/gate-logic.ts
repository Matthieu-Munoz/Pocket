// The gate's decisions, pure (gate.tsx runs them):
//
// - `lockedRoute`: what a browser without the key shows (the shared
//   `keyRoute`: the data-home screen, pairing, or a new Pocket);
// - `staleKey`: a browser whose key is of an older epoch than the Pocket's
//   (another device rotated it, design §6.6) pairs again, its store open
//   and kept: once the new key comes, every record it holds goes up under
//   it (`moveToNewKey`), its unsent changes included, then the store starts
//   again. Nothing is forgotten or deleted before that. Never a stopped copy
//   (`stoppedCopy`: it froze when sync went off with another home): its old
//   budget never reaches the new one, so it doesn't pair from here; the
//   stopped screen (`SyncModeGate`) deletes it first, then it pairs;
// - `resumeAtLaunch`: a rotation this browser left halfway goes on at the
//   next open, before the stale check (which it would trip).
import {
  ApiError,
  canResumeRotation,
  keyIsStale,
  keyRoute,
  type MeResponse,
} from "@pocket/shared";

/**
 * When a check that didn't conclude (offline) is asked again: back online, at
 * the first sync that ends well, else at a later sync, once a wait that grows
 * with each failure is over. Nothing is asked by itself.
 */
export class AskAgain {
  private failures = 0;
  private at: number | null = null;

  failed(now: number): void {
    this.at = now + Math.min(AGAIN_MS * 2 ** this.failures++, AGAIN_MAX_MS);
  }

  concluded(): void {
    this.failures = 0;
    this.at = null;
  }

  /** Once for each failure. `well`: a sync just ended well, `online`: the browser is back online. */
  due(now: number, on?: "well" | "online"): boolean {
    if (this.at === null) return false;
    const atOnce = on === "online" || (on === "well" && this.failures === 1);
    if (!atOnce && now < this.at) return false;
    this.at = null;
    return true;
  }
}
const AGAIN_MS = 5_000;
const AGAIN_MAX_MS = 10 * 60_000;

export type LockedRoute = "newPocket" | "pair" | "dataHome";

export function lockedRoute(
  me: MeResponse,
  hasEnvelope: boolean,
  legacyOwner = false,
): LockedRoute {
  return keyRoute(me, hasEnvelope, { legacyOwner });
}

/** The shared rule (`keyIsStale`). */
export const staleKey = keyIsStale;

/** The shared rule (`canResumeRotation`). */
export const resumeAtLaunch = canResumeRotation;

/**
 * This browser's copy froze when sync went off with another home
 * (`stoppedAt`): it never moves under a new key (`moveToNewKey`).
 */
export function stoppedCopy(me: MeResponse): boolean {
  return me.devices.some((d) => d.id === me.deviceId && d.stoppedAt != null);
}

/** No answer, or none that says anything: asked again later. */
export const unanswered = (error: unknown): boolean =>
  error instanceof ApiError &&
  (error.status === 0 || error.status === 429 || error.status >= 500);
