// Key envelopes and rotation (local-first design §6.1, §6.6). The server
// keeps the data key wrapped by the recovery phrase, one envelope per epoch,
// as opaque bytes, and the two phases of a rotation: `begin` accepts records
// and envelopes under both epochs, `commit` deletes the old epoch's.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import type {
  Id,
  KeyEnvelope,
  KeyEnvelopePutRequest,
  KeyRotateRequest,
  KeyRotateResponse,
} from "@pocket/shared";
import { notFound } from "@/server/api";
import {
  type DeviceViewer,
  epochStale,
  fromBase64url,
  syncOff,
  toBase64url,
} from "@/server/relay/http";

const { keyEnvelopes, pockets, syncRecords } = schema;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Pocket = typeof pockets.$inferSelect;

function envelopeOut(row: typeof keyEnvelopes.$inferSelect): KeyEnvelope {
  return {
    kind: row.kind,
    epoch: row.epoch,
    blob: toBase64url(row.blob),
    createdAt: row.createdAt.toISOString(),
  };
}

async function readPocket(db: Db | Tx, pocketId: Id, lock: boolean) {
  const query = db
    .select()
    .from(pockets)
    .where(sql`${pockets.id} = ${pocketId}`);
  const [pocket] = lock ? await query.for("update") : await query;
  if (!pocket) throw notFound();
  return pocket;
}

/**
 * Envelopes live with the server copy. With sync off there is none, except
 * the one the data home puts first when it turns sync back on (§8.2): so
 * only the home device reads or writes them then; any other gets sync_off.
 */
function checkMode(pocket: Pocket, viewer: DeviceViewer): void {
  if (pocket.syncMode === "local" && pocket.homeDeviceId !== viewer.deviceId) {
    throw syncOff();
  }
}

/** `GET keys/envelope`: the current epoch's recovery envelope, null before the phrase exists. */
export async function getEnvelope(
  db: Db,
  viewer: DeviceViewer,
): Promise<KeyEnvelope | null> {
  const pocket = await readPocket(db, viewer.pocketId, false);
  checkMode(pocket, viewer);
  const [row] = await db
    .select()
    .from(keyEnvelopes)
    .where(
      sql`${keyEnvelopes.pocketId} = ${pocket.id} and ${keyEnvelopes.kind} = 'recovery' and ${keyEnvelopes.epoch} = ${pocket.keyEpoch}`,
    );
  return row ? envelopeOut(row) : null;
}

/**
 * `PUT keys/envelope`: stores or replaces the envelope of `kind` for
 * `epoch`, the Pocket's current or pending one (else epoch_stale). A new
 * phrase only rewraps: same epoch, new blob.
 */
export async function putEnvelope(
  db: Db,
  viewer: DeviceViewer,
  input: KeyEnvelopePutRequest,
  now: Date = new Date(),
): Promise<KeyEnvelope> {
  return db.transaction(async (tx) => {
    const pocket = await readPocket(tx, viewer.pocketId, true);
    checkMode(pocket, viewer);
    if (
      input.epoch !== pocket.keyEpoch &&
      input.epoch !== pocket.pendingKeyEpoch
    ) {
      throw epochStale();
    }
    const [row] = await tx
      .insert(keyEnvelopes)
      .values({
        pocketId: pocket.id,
        kind: input.kind,
        epoch: input.epoch,
        blob: fromBase64url(input.blob),
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: [keyEnvelopes.pocketId, keyEnvelopes.kind, keyEnvelopes.epoch],
        set: { blob: sql`excluded.blob`, createdAt: sql`excluded.created_at` },
      })
      .returning();
    if (!row) throw new Error("putEnvelope: upsert failed");
    return envelopeOut(row);
  });
}

/**
 * `POST keys/rotate` (§6.6), with Cloud Sync on only. `begin` with the
 * current epoch + 1 sets it pending (again: no change). `commit` with the
 * pending epoch makes it current and deletes the older epochs' records and
 * envelopes (again, once committed: no change). Anything else: epoch_stale.
 */
export async function rotateKey(
  db: Db,
  viewer: DeviceViewer,
  input: KeyRotateRequest,
): Promise<KeyRotateResponse> {
  return db.transaction(async (tx) => {
    const pocket = await readPocket(tx, viewer.pocketId, true);
    if (pocket.syncMode !== "cloud") throw syncOff();
    const next = {
      keyEpoch: pocket.keyEpoch,
      pendingKeyEpoch: pocket.pendingKeyEpoch,
    };

    if (input.phase === "begin") {
      const fresh =
        input.epoch === pocket.keyEpoch + 1 &&
        (pocket.pendingKeyEpoch === null ||
          pocket.pendingKeyEpoch === input.epoch);
      if (!fresh) throw epochStale();
      next.pendingKeyEpoch = input.epoch;
    } else if (pocket.pendingKeyEpoch === input.epoch) {
      next.keyEpoch = input.epoch;
      next.pendingKeyEpoch = null;
      await tx
        .delete(syncRecords)
        .where(
          sql`${syncRecords.pocketId} = ${pocket.id} and ${syncRecords.epoch} < ${input.epoch}`,
        );
      await tx
        .delete(keyEnvelopes)
        .where(
          sql`${keyEnvelopes.pocketId} = ${pocket.id} and ${keyEnvelopes.epoch} < ${input.epoch}`,
        );
    } else if (
      !(pocket.keyEpoch === input.epoch && pocket.pendingKeyEpoch === null)
    ) {
      throw epochStale();
    }

    await tx.update(pockets).set(next).where(sql`${pockets.id} = ${pocket.id}`);
    return next;
  });
}
