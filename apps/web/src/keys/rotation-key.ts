// Where an unfinished rotation keeps itself on this browser: its new data key
// in the key store, under its own id, and its step in localStorage. Apart
// from rotation.ts so the wipe (local/wipe.ts) clears both without importing
// the rotation itself.
import { type Id, idFor } from "@pocket/shared";

export const rotationKeyId = (pocketId: Id): Id =>
  idFor("meta", ["keys-ux/rotation", pocketId]);

export const rotationStateItem = (pocketId: Id): string =>
  `pocket.rotation.${pocketId}`;
