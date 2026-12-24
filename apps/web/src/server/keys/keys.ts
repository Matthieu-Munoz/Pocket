// Key envelopes and rotation (local-first design §6.1, §6.6). The server
// keeps the data key wrapped by the recovery phrase, one envelope per epoch,
// as opaque bytes, and the two phases of a rotation: `begin` accepts records
// and envelopes under both epochs, `commit` deletes the old epoch's. Each
// step carries the proof of the key it is about (proof.ts).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  CONFLICT_MESSAGES,
  type DeviceKeyRequest,
  type DeviceKeyResponse,
  envelopeTag,
  type KeyEnvelope,
  type KeyEnvelopePutRequest,
  type KeyRotateRequest,
  type KeyRotateResponse,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { conflict, invalid, notFound } from "@/server/api";
import { type PocketRow, pocketWrite, type Tx } from "@/server/pocket/guard";
import {
  type DeviceViewer,
  epochStale,
  fromBase64url,
  keyUnconfirmed,
  LocalFirstError,
  requireSync,
  syncOff,
  toBase64url,
  withoutBlobs,
} from "@/server/relay/http";
import {
  checkProof,
  deletePendingCopy,
  isNew,
  NO_ROTATION,
  recordKey,
  requireProof,
  sameKey,
  verifierOf,
} from "./proof";

const { devices, keyEnvelopes, pockets, syncParts, syncRecords } = schema;

function envelopeOut(row: typeof keyEnvelopes.$inferSelect): KeyEnvelope {
  return {
    kind: row.kind,
    epoch: row.epoch,
    blob: toBase64url(row.blob),
    createdAt: row.createdAt.toISOString(),
  };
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
  const [pocket] = await db
    .select()
    .from(pockets)
    .where(sql`${pockets.id} = ${viewer.pocketId}`);
  if (!pocket) throw notFound();
  requireSync(pocket);
  const [row] = await db
    .select()
    .from(keyEnvelopes)
    .where(
      sql`${keyEnvelopes.pocketId} = ${pocket.id} and ${keyEnvelopes.kind} = 'recovery' and ${keyEnvelopes.epoch} = ${pocket.keyEpoch}`,
    );
  return row ? envelopeOut(row) : null;
}

/** The recovery envelope stored for `epoch`. */
async function storedEnvelope(tx: Tx, pocket: PocketRow, epoch: number) {
  const [row] = await tx
    .select()
    .from(keyEnvelopes)
    .where(
      sql`${keyEnvelopes.pocketId} = ${pocket.id} and ${keyEnvelopes.kind} = 'recovery' and ${keyEnvelopes.epoch} = ${epoch}`,
    );
  return row;
}

/**
 * `PUT keys/envelope`: stores or replaces the envelope of `kind` for
 * `epoch`, the Pocket's current or pending one (else epoch_stale), with the
 * proof of that epoch's key (else key_refused). A new phrase only rewraps:
 * same epoch, new blob. A stored envelope is replaced only by the device
 * that wrote it, or with `replaces` equal to its tag; else 409 conflict and
 * the stored one stays (the Pocket is locked, so two writers take turns).
 * The current one doesn't change once a rotation has stored the next one.
 *
 * A new Pocket's first envelope sets the key the Pocket checks from then
 * on. An older Pocket's never does: it takes a first envelope as it always
 * did, and none is replaced until its key is confirmed (key_unconfirmed).
 */
export async function putEnvelope(
  db: Db,
  viewer: DeviceViewer,
  input: KeyEnvelopePutRequest,
  now: Date = new Date(),
): Promise<KeyEnvelope> {
  return withoutBlobs("envelope", () =>
    pocketWrite(db, viewer, async (tx, { pocket, device }) => {
      requireSync(pocket);
      if (device.stoppedAt) throw syncOff();
      const stored = await storedEnvelope(tx, pocket, input.epoch);
      // Another device's first run won: said before the key is looked at, so
      // the client knows it joins that Pocket (`conflict`, api/keys.ts).
      if (
        input.epoch === pocket.keyEpoch &&
        stored &&
        input.replaces === undefined &&
        stored.writtenBy !== viewer.deviceId
      ) {
        throw conflict(CONFLICT_MESSAGES.envelopeChanged);
      }
      const verifier = checkProof(pocket, input.epoch, input.proof);
      // The first envelope sent again after a lost answer: the same device,
      // and nothing sealed yet.
      const again =
        stored?.writtenBy === viewer.deviceId &&
        input.replaces === undefined &&
        pocket.lastSeq === 0;
      if (verifier === null && stored && !again) throw keyUnconfirmed();
      if (
        !mayReplace(stored, viewer, input) ||
        (input.epoch === pocket.keyEpoch &&
          pocket.pendingKeyEpoch !== null &&
          (await storedEnvelope(tx, pocket, pocket.pendingKeyEpoch)))
      ) {
        throw conflict(CONFLICT_MESSAGES.envelopeChanged);
      }
      const shown =
        verifier ??
        (input.proof === undefined ? null : verifierOf(input.proof));
      if (shown) await recordKey(tx, pocket, device, shown);
      if (verifier === null && shown && (await isNew(tx, pocket))) {
        await tx
          .update(pockets)
          .set({ keyVerifier: shown })
          .where(sql`${pockets.id} = ${pocket.id}`);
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
 * `POST keys/rotate` (§6.6), with Cloud Sync on only.
 *
 * `begin` with the current epoch + 1 proves the current key and names the
 * next one (`next`, its verifier). The same `next` again changes nothing;
 * another one replaces a rotation that didn't finish, whose rows and
 * envelope go.
 *
 * `commit` with the pending epoch proves the next key and needs its recovery
 * envelope stored (else 409 conflict): that key becomes the current one and
 * the older epochs' records and envelopes are deleted. Sent again by the
 * same key it answers the epochs as they are; another key is refused.
 *
 * Any other epoch: epoch_stale.
 */
export async function rotateKey(
  db: Db,
  viewer: DeviceViewer,
  input: KeyRotateRequest,
): Promise<KeyRotateResponse> {
  return pocketWrite(db, viewer, async (tx, { pocket, device }) => {
    requireSync(pocket);
    if (device.stoppedAt) throw syncOff();
    const asIs = {
      keyEpoch: pocket.keyEpoch,
      pendingKeyEpoch: pocket.pendingKeyEpoch,
    };
    const save = async (set: Partial<PocketRow>) => {
      await tx
        .update(pockets)
        .set(set)
        .where(sql`${pockets.id} = ${pocket.id}`);
      return {
        keyEpoch: set.keyEpoch ?? asIs.keyEpoch,
        pendingKeyEpoch:
          set.pendingKeyEpoch === undefined
            ? asIs.pendingKeyEpoch
            : set.pendingKeyEpoch,
      };
    };

    if (input.phase === "begin") {
      const fresh =
        input.epoch === pocket.keyEpoch + 1 &&
        (pocket.pendingKeyEpoch === null ||
          pocket.pendingKeyEpoch === input.epoch);
      if (!fresh) throw epochStale();
      const current = requireProof(pocket, pocket.keyEpoch, input.proof);
      if (input.next === undefined) {
        throw invalid(SCHEMA_MESSAGES.invalidRequest);
      }
      const next = fromBase64url(input.next);
      if (sameKey(next, current)) throw invalid(SCHEMA_MESSAGES.invalidRequest);
      await recordKey(tx, pocket, device, current);
      if (sameKey(next, pocket.pendingKeyVerifier)) return asIs;
      await deletePendingCopy(tx, pocket);
      return save({
        pendingKeyEpoch: input.epoch,
        pendingKeyVerifier: next,
        pendingKeyDeviceId: device.id,
      });
    }

    if (
      input.epoch !== pocket.keyEpoch &&
      input.epoch !== pocket.pendingKeyEpoch
    ) {
      throw epochStale();
    }
    const verifier = requireProof(pocket, input.epoch, input.proof);
    await recordKey(tx, pocket, device, verifier);
    if (input.epoch === pocket.keyEpoch) return asIs;
    if (!(await storedEnvelope(tx, pocket, input.epoch))) {
      throw conflict(CONFLICT_MESSAGES.envelopeChanged);
    }
    await tx.delete(syncParts).where(sql`${syncParts.pocketId} = ${pocket.id}`);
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
    // A home's way back opens the budget it had: under the outgoing key that
    // is this one, which has moved on.
    if (pocket.keyVerifier) {
      await tx
        .update(devices)
        .set({ homeKeyVerifier: null, homeKeyEpoch: null })
        .where(
          sql`${devices.pocketId} = ${pocket.id} and ${devices.homeKeyVerifier} = ${sql.param(pocket.keyVerifier, devices.homeKeyVerifier)}`,
        );
    }
    return save({
      ...NO_ROTATION,
      keyEpoch: input.epoch,
      keyVerifier: verifier,
    });
  });
}

/**
 * `POST devices/key`: the device shows the key it holds, so it may be named
 * the data home (`setSyncMode`). In an unconfirmed Pocket it is a claim the
 * operator reads. `restart` puts a stopped device back to work with a new
 * copy: its mark goes, and it pulls from the start. Without `restart`, a
 * refused key (another one, or an older epoch's) is noted all the same as
 * the one this device holds: it may be a former home's, which it opens its
 * way back with, or one the operator needs to see (scripts/confirm-key.ts).
 */
export async function showDeviceKey(
  db: Db,
  viewer: DeviceViewer,
  input: DeviceKeyRequest,
): Promise<DeviceKeyResponse> {
  const shown = await pocketWrite(
    db,
    viewer,
    async (tx, { pocket, device }) => {
      if (input.restart) requireSync(pocket);
      const claim = verifierOf(input.proof);
      let verifier: Uint8Array | null;
      try {
        verifier = checkProof(pocket, input.epoch, input.proof);
      } catch (error) {
        if (input.restart || !(error instanceof LocalFirstError)) throw error;
        await recordKey(tx, pocket, device, claim);
        return error;
      }
      await recordKey(tx, pocket, device, claim);
      if (input.restart && device.stoppedAt) {
        await tx
          .update(devices)
          .set({ stoppedAt: null, pulledSeq: 0, pullReceipt: null })
          .where(sql`${devices.id} = ${device.id}`);
      }
      const [waiting] = await tx
        .select({ id: devices.id })
        .from(devices)
        .where(
          sql`${devices.pocketId} = ${pocket.id} and ${devices.revokedAt} is null and ${devices.keyVerifier} is null`,
        )
        .limit(1);
      return { confirmed: verifier !== null, allUpdated: !waiting };
    },
  );
  if (shown instanceof LocalFirstError) throw shown;
  return shown;
}
