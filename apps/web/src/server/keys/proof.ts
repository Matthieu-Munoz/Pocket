// Key proofs (security round, SD1): what shows that a device holds the
// Pocket's data key. The server keeps each key's verifier (the SHA-256 of
// its proof) and never learns the key.
import "server-only";
import { timingSafeEqual } from "node:crypto";
import { schema, sql } from "@pocket/db";
import { keyVerifier } from "@pocket/shared";
import type { DeviceRow, PocketRow, Tx } from "@/server/pocket/guard";
import {
  epochStale,
  fromBase64url,
  keyRefused,
  keyUnconfirmed,
} from "@/server/relay/http";

const { devices, keyEnvelopes, syncParts, syncRecords } = schema;

export const verifierOf = (proof: string): Uint8Array =>
  fromBase64url(keyVerifier(proof));

/** Whether two verifiers are the same key's, in constant time. */
export function sameKey(a: Uint8Array | null, b: Uint8Array | null): boolean {
  return (
    a !== null && b !== null && a.length === b.length && timingSafeEqual(a, b)
  );
}

/**
 * Checks `proof` against the key of `epoch`, the current or the pending one
 * (else epoch_stale), and answers its verifier; a proof that is missing or
 * another key's is key_refused. Null: the Pocket is from before proofs and
 * its current key isn't confirmed yet, so the caller decides what may go on
 * without one. A pending epoch always has a verifier; one begun before
 * proofs has none and is begun again.
 */
export function checkProof(
  pocket: PocketRow,
  epoch: number,
  proof: string | undefined,
): Uint8Array | null {
  const current = epoch === pocket.keyEpoch;
  if (!current && epoch !== pocket.pendingKeyEpoch) throw epochStale();
  const expected = current ? pocket.keyVerifier : pocket.pendingKeyVerifier;
  if (expected === null) {
    if (current) return null;
    throw pocket.keyVerifier === null ? keyUnconfirmed() : keyRefused();
  }
  if (proof === undefined || !sameKey(verifierOf(proof), expected)) {
    throw keyRefused();
  }
  return expected;
}

/** `checkProof` for what an unconfirmed Pocket can't do yet: key_unconfirmed. */
export function requireProof(
  pocket: PocketRow,
  epoch: number,
  proof: string | undefined,
): Uint8Array {
  const verifier = checkProof(pocket, epoch, proof);
  if (verifier === null) throw keyUnconfirmed();
  return verifier;
}

/** Records the key this device last showed (in an unconfirmed Pocket, claimed). */
export async function recordKey(
  tx: Tx,
  device: DeviceRow,
  verifier: Uint8Array,
): Promise<void> {
  if (sameKey(device.keyVerifier, verifier)) return;
  await tx
    .update(devices)
    .set({ keyVerifier: verifier })
    .where(sql`${devices.id} = ${device.id}`);
}

/** Pocket columns with no rotation under way. */
export const NO_ROTATION = {
  pendingKeyEpoch: null,
  pendingKeyVerifier: null,
  pendingKeyDeviceId: null,
} as const;

/** Deletes what an unfinished rotation stored under its epoch. */
export async function deletePendingCopy(
  tx: Tx,
  pocket: PocketRow,
): Promise<void> {
  const epoch = pocket.pendingKeyEpoch;
  if (epoch === null) return;
  await tx
    .delete(syncRecords)
    .where(
      sql`${syncRecords.pocketId} = ${pocket.id} and ${syncRecords.epoch} = ${epoch}`,
    );
  // `upload` is JSON [slot, hlc, epoch, count, digest] (relay.ts).
  await tx
    .delete(syncParts)
    .where(
      sql`${syncParts.pocketId} = ${pocket.id} and (${syncParts.upload}::json->>2)::int = ${epoch}`,
    );
  await tx
    .delete(keyEnvelopes)
    .where(
      sql`${keyEnvelopes.pocketId} = ${pocket.id} and ${keyEnvelopes.epoch} = ${epoch}`,
    );
}
