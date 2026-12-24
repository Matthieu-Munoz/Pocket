// A Pocket from before key proofs, until its key is confirmed (security
// round, SD2). The one fixed point is the device that wrote the recovery
// envelope: the devices on its side are itself and those that claim the same
// key. A claim is what a device last showed (`devices.key_verifier`); an
// older app shows nothing and claims none. None of this says whose a device
// is, so it only shares out the room, and never deletes a row.
import "server-only";
import { schema, sql } from "@pocket/db";
import type { Id } from "@pocket/shared";
import type { PocketRow, Tx } from "@/server/pocket/guard";
import { sameKey } from "./proof";

const { devices, keyEnvelopes } = schema;

/**
 * The devices that aren't on the envelope writer's side, removed ones
 * included. Null when the writer isn't known (no envelope yet, or one from
 * before it was recorded): there is no side to tell the others from.
 */
export async function devicesOffSide(
  tx: Tx,
  pocket: PocketRow,
): Promise<Set<Id> | null> {
  const [envelope] = await tx
    .select({ writtenBy: keyEnvelopes.writtenBy })
    .from(keyEnvelopes)
    .where(
      sql`${keyEnvelopes.pocketId} = ${pocket.id} and ${keyEnvelopes.kind} = 'recovery' and ${keyEnvelopes.epoch} = ${pocket.keyEpoch}`,
    );
  if (!envelope?.writtenBy) return null;
  const all = await tx
    .select({ id: devices.id, claim: devices.keyVerifier })
    .from(devices)
    .where(sql`${devices.pocketId} = ${pocket.id}`);
  const writer = all.find((d) => d.id === envelope.writtenBy);
  if (!writer) return null;
  return new Set(
    all
      .filter((d) => d.id !== writer.id && !sameKey(d.claim, writer.claim))
      .map((d) => d.id),
  );
}
