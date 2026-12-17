// Key envelopes and rotation (local-first design §6.1, §6.6). The server
// keeps the data key wrapped by the recovery phrase, one envelope per epoch,
// as opaque bytes, and the two phases of a rotation: `begin` accepts records
// and envelopes under both epochs, `commit` deletes the old epoch's.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  CONFLICT_MESSAGES,
  envelopeTag,
  type Id,
  type KeyEnvelope,
  type KeyEnvelopePutRequest,
  type KeyRotateRequest,
  type KeyRotateResponse,
} from "@pocket/shared";
import { conflict, notFound } from "@/server/api";
import {
  type DeviceViewer,
  epochStale,
  fromBase64url,
  requireSync,
  syncOff,
  toBase64url,
  withoutBlobs,
} from "@/server/relay/http";

const { keyEnvelopes, pockets, syncRecords } = schema;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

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
 * `GET keys/envelope`: the current epoch's recovery envelope, null before
 * the phrase exists. Envelopes live with the server copy: with sync off
 * there is none and every device gets sync_off (requireSync); the data home
 * puts one after it turns sync on (§8.2).
 */
export async function getEnvelope(
  db: Db,
  viewer: DeviceViewer,
): Promise<KeyEnvelope | null> {
  const pocket = await readPocket(db, viewer.pocketId, false);
  requireSync(pocket);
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
 * phrase only rewraps: same epoch, new blob. A stored envelope is replaced
 * only by the device that wrote it, or with `replaces` equal to its tag;
 * else 409 conflict and the stored one stays (the row is locked with the
 * Pocket, so two writers take turns).
 */
export async function putEnvelope(
  db: Db,
  viewer: DeviceViewer,
  input: KeyEnvelopePutRequest,
  now: Date = new Date(),
): Promise<KeyEnvelope> {
  return withoutBlobs("envelope", () =>
    db.transaction(async (tx) => {
      const pocket = await readPocket(tx, viewer.pocketId, true);
      requireSync(pocket);
      if (
        input.epoch !== pocket.keyEpoch &&
        input.epoch !== pocket.pendingKeyEpoch
      ) {
        throw epochStale();
      }
      const [stored] = await tx
        .select()
        .from(keyEnvelopes)
        .where(
          sql`${keyEnvelopes.pocketId} = ${pocket.id} and ${keyEnvelopes.kind} = ${input.kind} and ${keyEnvelopes.epoch} = ${input.epoch}`,
        );
      if (!mayReplace(stored, viewer, input)) {
        throw conflict(CONFLICT_MESSAGES.envelopeChanged);
      }
      const [row] = await tx
        .insert(keyEnvelopes)
        .values({
          pocketId: pocket.id,
          kind: input.kind,
          epoch: input.epoch,
          blob: fromBase64url(input.blob),
          createdAt: now,
          writtenBy: viewer.deviceId,
        })
        .onConflictDoUpdate({
          target: [
            keyEnvelopes.pocketId,
            keyEnvelopes.kind,
            keyEnvelopes.epoch,
          ],
          set: {
            blob: sql`excluded.blob`,
            createdAt: sql`excluded.created_at`,
            writtenBy: sql`excluded.written_by`,
          },
        })
        .returning();
      if (!row) throw new Error("putEnvelope: upsert failed");
      return envelopeOut(row);
    }),
  );
}

/**
 * Whether `input` may be written over `stored`: none stored (unless the
 * device meant to replace one), the tag it read, or, with no tag, an
 * envelope this device wrote.
 */
function mayReplace(
  stored: typeof keyEnvelopes.$inferSelect | undefined,
  viewer: DeviceViewer,
  input: KeyEnvelopePutRequest,
): boolean {
  if (!stored) return input.replaces === undefined;
  if (input.replaces !== undefined) {
    return input.replaces === envelopeTag(toBase64url(stored.blob));
  }
  return stored.writtenBy === viewer.deviceId;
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
        .delete(schema.syncParts)
        .where(sql`${schema.syncParts.pocketId} = ${pocket.id}`);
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
