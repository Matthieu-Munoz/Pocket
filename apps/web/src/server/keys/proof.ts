// Key proofs (security round, SD1): what shows that a device holds the
// Pocket's data key. The server keeps each key's verifier (the SHA-256 of
// its proof) and never learns the key.
import "server-only";
import { timingSafeEqual } from "node:crypto";
import { schema, sql } from "@pocket/db";
import { type Id, keyVerifier } from "@pocket/shared";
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

/** A Pocket that never held anything: no key on record, no record, no envelope. */
export async function isNew(tx: Tx, pocket: PocketRow): Promise<boolean> {
  if (pocket.keyVerifier !== null || pocket.lastSeq !== 0) return false;
  const [held] = await tx.execute<{ any: boolean }>(
    sql`select exists (select 1 from ${syncRecords} where ${syncRecords.pocketId} = ${pocket.id})
      or exists (select 1 from ${keyEnvelopes} where ${keyEnvelopes.pocketId} = ${pocket.id}) as any`,
  );
  return held?.any === false;
}

/**
 * Records the key this device last showed (in an unconfirmed Pocket,
 * claimed).
 *
 * One that shows the Pocket's current key has its budget: another home key,
 * or a home epoch still waiting for its key (`keepOldHomeKey`), goes. For
 * such an epoch, any other key is the one its budget had: it becomes the
 * device's home key.
 */
export async function recordKey(
  tx: Tx,
  pocket: PocketRow,
  device: DeviceRow,
  verifier: Uint8Array,
): Promise<void> {
  const set: Partial<DeviceRow> = {};
  if (!sameKey(device.keyVerifier, verifier)) set.keyVerifier = verifier;
  if (sameKey(verifier, pocket.keyVerifier)) {
    if (
      device.homeKeyEpoch !== null &&
      !sameKey(verifier, device.homeKeyVerifier)
    ) {
      set.homeKeyVerifier = null;
      set.homeKeyEpoch = null;
    }
  } else if (device.homeKeyVerifier === null && device.homeKeyEpoch !== null) {
    set.homeKeyVerifier = verifier;
    set.homeKeyEpoch = await firstEpoch(
      tx,
      device.pocketId,
      verifier,
      device.homeKeyEpoch,
    );
  }
  if (Object.keys(set).length > 0) {
    await tx.update(devices).set(set).where(sql`${devices.id} = ${device.id}`);
  }
}

/** The lowest epoch any home of the Pocket has on record for the key of `verifier`, or `epoch`. */
async function firstEpoch(
  tx: Tx,
  pocketId: Id,
  verifier: Uint8Array,
  epoch: number,
): Promise<number> {
  const [row] = await tx
    .select({ first: sql<number | null>`min(${devices.homeKeyEpoch})` })
    .from(devices)
    .where(
      sql`${devices.pocketId} = ${pocketId} and ${devices.homeKeyVerifier} = ${sql.param(verifier, devices.homeKeyVerifier)}`,
    );
  return Math.min(row?.first ?? epoch, epoch);
}

/**
 * Marks `device` as the home whose budget has the key of `verifier`, the
 * Pocket's since `epoch`; answers the epoch kept. A key that was already a
 * home's, on this device or another, keeps its first epoch, so the order of
 * the budgets never changes.
 */
export async function recordHomeKey(
  tx: Tx,
  device: DeviceRow,
  verifier: Uint8Array,
  epoch: number,
): Promise<number> {
  const first = await firstEpoch(tx, device.pocketId, verifier, epoch);
  await tx
    .update(devices)
    .set({ homeKeyVerifier: verifier, homeKeyEpoch: first })
    .where(sql`${devices.id} = ${device.id}`);
  return first;
}

/**
 * `recordHomeKey` for a home whose key becomes the Pocket's: the budget is
 * in use again, so the homes that came after it first began can't take
 * theirs back in turn.
 */
export async function recordHomeInUse(
  tx: Tx,
  device: DeviceRow,
  verifier: Uint8Array,
  epoch: number,
): Promise<void> {
  const first = await recordHomeKey(tx, device, verifier, epoch);
  await tx
    .update(devices)
    .set({ homeKeyVerifier: null, homeKeyEpoch: null })
    .where(
      sql`${devices.pocketId} = ${device.pocketId} and ${devices.homeKeyEpoch} > ${first}
        and (${devices.homeKeyVerifier} is null or ${devices.homeKeyVerifier} <> ${sql.param(verifier, devices.homeKeyVerifier)})`,
    );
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
