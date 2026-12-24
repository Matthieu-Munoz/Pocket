// A Pocket from before key proofs, until its key is confirmed: whose rows
// are most likely the owner's (security round, SD2). The one fixed point is
// the device that wrote the recovery envelope; a device is on its side when
// it claims the same key. A claim is what a device last showed
// (`devices.key_verifier`); an older app shows nothing and claims none.
import "server-only";
import { schema, sql } from "@pocket/db";
import type { Id } from "@pocket/shared";
import type { DeviceRow, PocketRow, Tx } from "@/server/pocket/guard";
import { sameKey } from "./proof";

const { devices, keyEnvelopes } = schema;

/** The device that wrote the current envelope, and the key it claims (null: none known). */
async function envelopeWriter(
  tx: Tx,
  pocket: PocketRow,
): Promise<{ id: Id; claim: Uint8Array | null } | null> {
  const [row] = await tx
    .select({ id: devices.id, claim: devices.keyVerifier })
    .from(keyEnvelopes)
    .innerJoin(devices, sql`${devices.id} = ${keyEnvelopes.writtenBy}`)
    .where(
      sql`${keyEnvelopes.pocketId} = ${pocket.id} and ${keyEnvelopes.kind} = 'recovery' and ${keyEnvelopes.epoch} = ${pocket.keyEpoch}`,
    );
  return row ?? null;
}

/** Whether `device` may fill an unconfirmed Pocket: the envelope's writer, or one that claims its key. */
export async function writesWithEnvelope(
  tx: Tx,
  pocket: PocketRow,
  device: { id: Id; claim: Uint8Array | null },
): Promise<boolean> {
  const writer = await envelopeWriter(tx, pocket);
  return (
    writer !== null &&
    (writer.id === device.id || sameKey(writer.claim, device.claim))
  );
}

/**
 * Whether, in an unconfirmed Pocket, `device` claims a key that isn't the
 * envelope writer's. Only when both claims are known: a device that claims
 * none has an older app, and its rows may well be the owner's.
 */
export async function claimsAnotherKey(
  tx: Tx,
  pocket: PocketRow,
  device: DeviceRow,
): Promise<boolean> {
  if (pocket.keyVerifier !== null || device.keyVerifier === null) return false;
  const writer = await envelopeWriter(tx, pocket);
  return (
    writer !== null &&
    writer.claim !== null &&
    !sameKey(writer.claim, device.keyVerifier)
  );
}
