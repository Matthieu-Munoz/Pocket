// Where an unfinished rotation keeps itself on this browser: its new data key
// in the key store, under its own id, and its step in localStorage. Apart
// from rotation.ts so the wipe (local/wipe.ts) clears both without importing
// the rotation itself.
import { type Id, idFor } from "@pocket/shared";

export const rotationKeyId = (pocketId: Id): Id =>
  idFor("meta", ["keys-ux/rotation", pocketId]);

export const rotationStateItem = (pocketId: Id): string =>
  `pocket.rotation.${pocketId}`;

/**
 * Whether a rotation is saved here from its commit on: its key may be the
 * Pocket's, and the last key this browser shows the relay is read as its own.
 * The store then leaves it to the launch to show one (`launch.ts`).
 */
export function rotationCommitted(pocketId: Id): boolean {
  try {
    const raw = localStorage.getItem(rotationStateItem(pocketId));
    const step = raw === null ? null : JSON.parse(raw).step;
    return step === "commit" || step === "switch";
  } catch {
    return false;
  }
}
