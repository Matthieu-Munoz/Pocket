// What the keys do at launch on Android (sign-in.md § Where sign-in leads,
// devices.md § Key rotation), in this order:
//
// 0. nothing while key work runs on this phone (`key-work.ts`): a rotation
//    or a key moving the store wipes it and opens it again, and its own
//    pushes may be refused as `epoch_stale` before its switch;
// 1. a rotation this phone left halfway goes on, before anything else: up
//    to its upload with the store open, from the commit on even with the
//    store gone (the switch wipes it, then opens it under the new key);
// 2. the owner's migration (`/migration`) while it isn't done: a phone
//    that holds the Phase 6 data and no key yet, or a migration begun;
//    never the first run there, which would make an empty Pocket and leave
//    the legacy data behind;
// 3. no key: the first run (`/first-run`, which sends a Pocket that
//    already exists to `/pair`); the store present but its key gone: the
//    restore (`/pair?etat=cle`). Not from under `/restore`, which makes the
//    key itself: a refused file or wrong words leave it on its screen;
// 4. the store open under a new Pocket's key whose first envelope isn't on
//    the relay: back to the first run (`/first-run`), which sends it; refused
//    there because another device made the Pocket's key at the same moment:
//    pairing (`/pair`), and everything the store holds moves under the key
//    it gets. Its push waits meanwhile (`firstEnvelope`);
// 5. the store open: whether another device rotated the key. A stale key
//    pairs again (`/pair?etat=nouvelle-cle`); the store stays open, and
//    once the new key comes everything it holds goes up under it (a
//    stopped copy goes aside instead, never pushed: `handover.ts`).
import { canResumeRotation, type RotationStep } from "@pocket/shared";
import type { FirstEnvelope, LocalPhase } from "@/data/local-store";

export type LaunchAction =
  | "wait"
  | "resumeRotation"
  | "migrate"
  | "firstRun"
  | "restoreKey"
  | "pair"
  | "checkStale"
  | "none";

export function launchAction(s: {
  signedIn: boolean;
  phase: LocalPhase["phase"];
  /**
   * The step of the saved rotation to go on with (`settleRotation`), null
   * when there is none; undefined while it's being read; `later`: it failed
   * and waits before it is tried again.
   */
  rotation: RotationStep | "later" | null | undefined;
  /**
   * The owner's migration: `begun` (saved, not done), `due` (the Phase 6
   * data on this phone, not begun), `no`; undefined while it's being read.
   */
  migration: "begun" | "due" | "no" | undefined;
  /** Key work running on this phone (a rotation, a key moving the store). */
  busy?: boolean;
  /** The open store's first envelope while it isn't on the relay. */
  firstEnvelope?: FirstEnvelope | null;
  /** On `/restore`, which brings a key of its own. */
  restoring?: boolean;
}): LaunchAction {
  if (!s.signedIn) return "none";
  if (s.busy) return "wait";
  if (s.rotation === undefined || s.migration === undefined) return "wait";
  const open = s.phase === "ready";
  if (s.rotation === "later") {
    // Its store may be gone until it ends: no other key is asked meanwhile.
    if (!open) return "wait";
  } else if (s.rotation !== null && canResumeRotation(s.rotation, open)) {
    return "resumeRotation";
  }
  if (s.migration === "begun") return "migrate";
  if (s.phase === "noKey" && s.migration === "due") return "migrate";
  if (s.phase === "noKey") return s.restoring ? "none" : "firstRun";
  if (s.phase === "keyMissing") return s.restoring ? "none" : "restoreKey";
  if (open && s.firstEnvelope === "pending") return "firstRun";
  if (open && s.firstEnvelope === "refused") return "pair";
  if (open) return "checkStale";
  return "wait";
}

/**
 * A key that came by pairing or the 12 words: the store opens with it, or,
 * when the store is open under an older epoch of the same Pocket (a stale
 * key) or under a key whose first envelope the relay refused (another
 * device's key is the Pocket's, at the same epoch), everything it holds
 * moves under it first.
 */
export function handoverPath(s: {
  /** The key the open store holds; null when no store is open. */
  open: { pocketId: string; epoch: number } | null;
  pocketId: string;
  epoch: number;
  /** The open store's first envelope was refused. */
  refused?: boolean;
  /** The key that came is the open store's own. */
  sameKey?: boolean;
}): "move" | "start" {
  return s.open !== null &&
    s.open.pocketId === s.pocketId &&
    // Two keys can carry one epoch: only the store's own opens it as it is.
    (s.open.epoch < s.epoch || s.refused === true || s.sameKey === false)
    ? "move"
    : "start";
}
