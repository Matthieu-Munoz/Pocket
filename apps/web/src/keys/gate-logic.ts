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
  canResumeRotation,
  keyIsStale,
  keyRoute,
  type MeResponse,
} from "@pocket/shared";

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
