// Where a device without the Pocket's key goes (docs/design/screens/
// sign-in.md § Where sign-in leads, pairing.md, sync.md § The data-home
// screen), the same rule on the web and on Android:
//
// - sync off, the data home elsewhere: _Tes données sont sur un autre
//   appareil_ (local-only's screen);
// - a Pocket that has its 12 words, or another live device: pairing
//   (_Ajoute cet appareil à ton Pocket_) or the 12 words;
// - the legacy owner's Pocket before its migration (no envelope yet): the
//   owner's phone migrates it and makes the key, so any other device pairs
//   (never a second, empty Pocket);
// - otherwise a new Pocket, this device its first one.
import type { MeResponse } from "../api/me";

export type KeyRoute = "newPocket" | "pair" | "dataHome";

export function keyRoute(
  me: MeResponse,
  hasEnvelope: boolean,
  opts: { legacyOwner?: boolean } = {},
): KeyRoute {
  const { pocket } = me;
  if (pocket.syncMode === "local" && pocket.homeDevice?.id !== me.deviceId) {
    return "dataHome";
  }
  const others = me.devices.filter(
    (d) => d.revokedAt === null && d.id !== me.deviceId,
  );
  if (hasEnvelope || others.length > 0 || opts.legacyOwner) return "pair";
  return "newPocket";
}

/**
 * A device whose key is of an older epoch than the Pocket's (another device
 * rotated it, design §6.6) can't read or send anything new: it pairs again,
 * its store kept open, then moves everything it holds under the new key
 * (`moveToNewKey`). Not while a rotation is still running.
 */
export function keyIsStale(s: {
  keptEpoch: number | null;
  serverEpoch: number;
  pending: number | null;
}): boolean {
  if (s.keptEpoch === null || s.pending !== null) return false;
  return s.keptEpoch < s.serverEpoch;
}

/** A key of an earlier epoch than the one this device holds: refused, nothing changed. */
export class OlderKeyError extends Error {
  constructor() {
    super("keys: a key older than this device's");
    this.name = "OlderKeyError";
  }
}

/**
 * A device never goes back to an earlier epoch's key: the server only ever
 * raises a Pocket's. Called with the key held for the same Pocket (null:
 * none) before a key that came is kept, opened or sent under.
 */
export function refuseOlderKey(
  held: { epoch: number } | null,
  next: { epoch: number },
): void {
  if (held !== null && next.epoch < held.epoch) throw new OlderKeyError();
}
