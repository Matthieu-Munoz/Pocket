// What a browser without the key shows (docs/design/screens/sign-in.md §
// Where sign-in leads, pairing.md, sync.md § The data-home screen):
//
// - sync off, the data home elsewhere: _Tes données sont sur un autre
//   appareil_ (local-only's screen);
// - a Pocket that has its 12 words, or another live device: pairing
//   (_Ajoute cet appareil à ton Pocket_) or the 12 words;
// - otherwise a new Pocket, the web being its first device: this browser
//   makes the key and the words, then _Premiers pas_.
import type { MeResponse } from "@pocket/shared";

export type LockedRoute = "newPocket" | "pair" | "dataHome";

export function lockedRoute(me: MeResponse, hasEnvelope: boolean): LockedRoute {
  const { pocket } = me;
  if (pocket.syncMode === "local" && pocket.homeDevice?.id !== me.deviceId) {
    return "dataHome";
  }
  const others = me.devices.filter(
    (d) => d.revokedAt === null && d.id !== me.deviceId,
  );
  if (hasEnvelope || others.length > 0) return "pair";
  return "newPocket";
}

/**
 * A browser whose kept key is of an older epoch than the Pocket's (another
 * device rotated the key, design §6.6) can't read or send anything new: it
 * forgets the key and pairs again. Its store goes with it, unless it holds
 * unsent changes: then it stays, and they come back as quarantined rows once
 * the new key opens it (counted in the sync status, never dropped).
 */
export function staleKeyAction(s: {
  keptEpoch: number | null;
  serverEpoch: number;
  pending: number | null;
  unsent: number;
}): "none" | "forget" | "forgetKeepStore" {
  if (s.keptEpoch === null || s.pending !== null) return "none";
  if (s.keptEpoch >= s.serverEpoch) return "none";
  return s.unsent > 0 ? "forgetKeepStore" : "forget";
}
