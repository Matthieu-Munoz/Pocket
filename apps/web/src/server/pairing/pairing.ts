// Pairing by QR code (local-first design §6.4). The new device opens a
// pairing (`POST pairings`, no body: its public key and the optical secret
// travel in the QR code only); another device of the Pocket puts its sealed
// handover in it once; the new device reads it once, which deletes it.
// 5 minutes. The payload is opaque bytes to the server.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  BLOB_MAX_BYTES,
  base64urlBytes,
  type Id,
  PAIRING_TTL_MS,
  type PairingCreated,
  type PairingPollResponse,
} from "@pocket/shared";
import { conflict, notFound } from "@/server/api";
import {
  type DeviceViewer,
  fromBase64url,
  refused,
  syncOff,
  toBase64url,
  tooLarge,
  withoutBlobs,
} from "@/server/relay/http";

const { pairings, pockets } = schema;

/** 09-content's _QR expired_: what the approving phone shows for a code already used. */
const ALREADY_USED = "Ce code a expiré.";

const ts = (date: Date) => sql`${date.toISOString()}::timestamptz`;

/**
 * `POST pairings`, with Cloud Sync on. One open pairing per device: a new
 * QR code replaces the last. Expired pairings of every Pocket go here too.
 */
export async function createPairing(
  db: Db,
  viewer: DeviceViewer,
  now: Date = new Date(),
): Promise<PairingCreated> {
  return db.transaction(async (tx) => {
    const [pocket] = await tx
      .select({ syncMode: pockets.syncMode })
      .from(pockets)
      .where(sql`${pockets.id} = ${viewer.pocketId}`);
    if (pocket?.syncMode !== "cloud") throw syncOff();
    await tx
      .delete(pairings)
      .where(
        sql`${pairings.expiresAt} <= ${ts(now)} or ${pairings.createdByDevice} = ${viewer.deviceId}`,
      );
    const expiresAt = new Date(now.getTime() + PAIRING_TTL_MS);
    const [row] = await tx
      .insert(pairings)
      .values({
        pocketId: viewer.pocketId,
        createdByDevice: viewer.deviceId,
        expiresAt,
        createdAt: now,
      })
      .returning({ id: pairings.id });
    if (!row) throw new Error("createPairing: insert failed");
    return { id: row.id, expiresAt: expiresAt.toISOString() };
  });
}

/** The Pocket's live pairing `id`, or 404; an expired one is deleted on the way. */
async function livePairing(db: Db, viewer: DeviceViewer, id: Id, now: Date) {
  const [row] = await db
    .select()
    .from(pairings)
    .where(
      sql`${pairings.id} = ${id} and ${pairings.pocketId} = ${viewer.pocketId}`,
    );
  if (!row) throw notFound();
  if (row.expiresAt.getTime() <= now.getTime()) {
    await db.delete(pairings).where(sql`${pairings.id} = ${id}`);
    throw notFound();
  }
  return row;
}

/**
 * `PUT pairings/[id]`: the approving device's sealed handover, once (a
 * second approval: 409). Not by the device that opened it.
 */
export async function approvePairing(
  db: Db,
  viewer: DeviceViewer,
  id: Id,
  payload: string,
  now: Date = new Date(),
): Promise<void> {
  const row = await livePairing(db, viewer, id, now);
  if (row.createdByDevice === viewer.deviceId) throw refused();
  if (base64urlBytes(payload) > BLOB_MAX_BYTES) throw tooLarge();
  const updated = await withoutBlobs("approve", () =>
    db
      .update(pairings)
      .set({ payload: fromBase64url(payload) })
      .where(sql`${pairings.id} = ${id} and ${pairings.payload} is null`)
      .returning({ id: pairings.id }),
  );
  if (updated.length === 0) throw conflict(ALREADY_USED);
}

/**
 * `GET pairings/[id]`, by the device that opened it only (anyone else: 404):
 * `waiting` until approved; then the payload, once, and the pairing is gone.
 */
export async function pollPairing(
  db: Db,
  viewer: DeviceViewer,
  id: Id,
  now: Date = new Date(),
): Promise<PairingPollResponse> {
  const row = await livePairing(db, viewer, id, now);
  if (row.createdByDevice !== viewer.deviceId) throw notFound();
  if (row.payload === null) {
    return { status: "waiting", expiresAt: row.expiresAt.toISOString() };
  }
  const [taken] = await db
    .delete(pairings)
    .where(sql`${pairings.id} = ${id} and ${pairings.payload} is not null`)
    .returning({ payload: pairings.payload });
  if (!taken?.payload) throw notFound();
  return { status: "approved", payload: toBase64url(taken.payload) };
}
