// The envelope this browser still has to upload, per Pocket, in
// localStorage (every tab reads it, the leader's sync included): `NEW` for
// a new Pocket's first envelope, `REFUSED` once the relay refused that one
// (another device's first run made the Pocket's key at the same moment),
// else the tag of the envelope new words replace (`keys/envelope.ts`).
//
// While a new Pocket's first envelope isn't on the relay, or was refused,
// the sync pulls but never pushes (`pushHeld`): rows sealed with a key no
// other device has must never reach the relay, where every other device
// would put them in quarantine. Refused, they move under the key pairing
// brings (`moveWebStore`), then `REFUSED` goes.
export const pendingEnvelopeItem = (pocketId: string): string =>
  `pocket.keys.envelope.${pocketId}`;
export const FIRST_ENVELOPE = "1";
export const REFUSED_ENVELOPE = "refused";

type ReadStorage = Pick<Storage, "getItem">;

/** Whether this browser's sync must hold its push for this Pocket. */
export function pushHeld(storage: ReadStorage, pocketId: string): boolean {
  const pending = storage.getItem(pendingEnvelopeItem(pocketId));
  return pending === FIRST_ENVELOPE || pending === REFUSED_ENVELOPE;
}

/** `pushHeld` on this browser's localStorage. */
export function browserPushHeld(pocketId: string): boolean {
  try {
    return pushHeld(globalThis.localStorage, pocketId);
  } catch {
    // A denied read cannot tell a pending first upload from a ready Pocket.
    // Pull as usual and check storage again on the next sync.
    return true;
  }
}
