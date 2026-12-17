// The encrypted relay (local-first design §5.4, §7.2): one sealed row per
// slot, the newest by HLC, and a per-Pocket `seq` pulls page by. The server
// never parses a blob: it checks sizes, the epoch, the clock and the mode,
// compares HLCs as strings, and stores the bytes as they came.
import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { type Db, schema, sql } from "@pocket/db";
import {
  BLOB_MAX_BYTES,
  base64urlBytes,
  CLOCK_SKEW_MAX_MS,
  hlcMillis,
  type Id,
  PART_BYTES,
  PUSH_MAX_RECORDS,
  type SealedRecordWire,
  type SyncPullResponse,
  type SyncPushResponse,
  type UploadPart,
} from "@pocket/shared";
import {
  clockSkew,
  type DeviceViewer,
  epochStale,
  fromBase64url,
  refused,
  requireSync,
  syncOff,
  toBase64url,
  tooLarge,
  withoutBlobs,
} from "./http";
import { relayLog } from "./log";

const { devices, pockets, syncRecords, syncParts } = schema;

/** A pull page: at most 500 records and about 1 MB of blobs (never empty while rows remain). */
export const PULL_PAGE_RECORDS = 500;
export const PULL_PAGE_BYTES = 1024 * 1024;

/**
 * The checks that need no database: at most 500 records, each blob at most
 * 64 KB (too_large), and no HLC more than 5 minutes ahead of `now`
 * (clock_skew). The whole body is already capped at 1 MB by withViewer.
 */
function checkPush(records: SealedRecordWire[], now: Date): void {
  if (records.length > PUSH_MAX_RECORDS) throw tooLarge();
  for (const record of records) {
    if (base64urlBytes(record.blob) > BLOB_MAX_BYTES) throw tooLarge();
  }
  const latest = now.getTime() + CLOCK_SKEW_MAX_MS;
  if (records.some((record) => hlcMillis(record.hlc) > latest)) {
    throw clockSkew(now);
  }
}

/**
 * `POST sync/changes`. In one transaction, with the Pocket's row locked (so
 * `seq` is handed out in commit order): refused while Cloud Sync is off, from
 * every device (sync_off, requireSync), from a stopped device (sync_off too),
 * or for an epoch that is neither the
 * current nor the pending one (epoch_stale); then each record is kept only if its HLC beats the stored
 * one's, and gets the next `seq`. A pushed version older than the stored one
 * comes back in `superseded` with the stored HLC; the same version again (a
 * retried push) is neither kept nor superseded.
 */
export async function pushChanges(
  db: Db,
  viewer: DeviceViewer,
  records: SealedRecordWire[],
  now: Date = new Date(),
  part?: UploadPart,
  receipt?: string,
): Promise<SyncPushResponse> {
  checkPush(records, now);
  if (part) {
    if (records.length || base64urlBytes(part.blob) > PART_BYTES)
      throw tooLarge();
    if (hlcMillis(part.hlc) > now.getTime() + CLOCK_SKEW_MAX_MS)
      throw clockSkew(now);
  }

  // One version per slot: the newest of the push (the outbox coalesces
  // anyway). A slot is its 16 bytes: two base64url spellings of the same
  // bytes (the last character's spare bits) are one slot, kept canonical.
  const bySlot = new Map<string, SealedRecordWire>();
  for (const record of records) {
    const slot = toBase64url(fromBase64url(record.slot));
    const seen = bySlot.get(slot);
    if (!seen || record.hlc > seen.hlc) bySlot.set(slot, { ...record, slot });
  }
  const pushed = [...bySlot.values()];

  const result = await withoutBlobs("push", () =>
    db.transaction(async (tx) => {
      const [pocket] = await tx
        .select()
        .from(pockets)
        .where(sql`${pockets.id} = ${viewer.pocketId}`)
        .for("update");
      requireSync(pocket);
      // A device whose copy froze when sync went off with another home
      // (`stopped_at`): its old budget never reaches the new one. It pulls
      // from the start once it holds a new copy, which clears the mark.
      const [device] = await tx
        .select({ stoppedAt: devices.stoppedAt, receipt: devices.pullReceipt })
        .from(devices)
        .where(sql`${devices.id} = ${viewer.deviceId}`);
      if (device?.stoppedAt) throw syncOff();
      const epochs = new Set([pocket.keyEpoch, pocket.pendingKeyEpoch]);
      if (part && !epochs.has(part.epoch)) throw epochStale();
      if (pushed.some((record) => !epochs.has(record.epoch))) {
        throw epochStale();
      }

      // Staging is scoped to the authenticated device. The Pocket lock
      // serializes restarts, mode changes, rotation and final publication.
      if (part) {
        const { slot, hlc, epoch, count, index, digest } = part;
        const upload = JSON.stringify([slot, hlc, epoch, count, digest]);
        const mine = sql`${syncParts.deviceId} = ${viewer.deviceId}`;
        if (index === 0) await tx.delete(syncParts).where(mine);
        const chunk = fromBase64url(part.blob);
        if (index < count - 1) {
          if (chunk.length !== PART_BYTES) throw refused();
          await tx
            .insert(syncParts)
            .values({
              deviceId: viewer.deviceId,
              pocketId: pocket.id,
              upload,
              part: index,
              blob: chunk,
            })
            .onConflictDoUpdate({
              target: [syncParts.deviceId, syncParts.part],
              set: { upload, blob: chunk },
            });
          return {
            response: { seq: pocket.lastSeq, superseded: [], staged: index },
            kept: 0,
            bytes: 0,
          };
        }
        const parts = await tx
          .select()
          .from(syncParts)
          .where(mine)
          .orderBy(syncParts.part);
        if (
          parts.length !== index ||
          parts.some((r, i) => r.part !== i || r.upload !== upload)
        )
          throw refused();
        const bytes = Buffer.concat([...parts.map((r) => r.blob), chunk]);
        if (
          bytes.length <= BLOB_MAX_BYTES ||
          createHash("sha256").update(bytes).digest("base64url") !== digest
        )
          throw refused();
        pushed.push({
          slot: toBase64url(fromBase64url(slot)),
          epoch,
          hlc,
          blob: toBase64url(bytes),
        });
        await tx.delete(syncParts).where(mine);
      }
      const stored = await tx
        .select({ slot: syncRecords.slot, hlc: syncRecords.hlc })
        .from(syncRecords)
        .where(
          sql`${syncRecords.pocketId} = ${pocket.id} and ${syncRecords.slot} in (${sql.join(
            pushed.map((record) =>
              sql.param(fromBase64url(record.slot), syncRecords.slot),
            ),
            sql`, `,
          )})`,
        );
      const storedHlc = new Map(
        stored.map((row) => [toBase64url(row.slot), row.hlc]),
      );

      let seq = pocket.lastSeq;
      const superseded: SyncPushResponse["superseded"] = [];
      const kept: (typeof syncRecords.$inferInsert)[] = [];
      for (const record of pushed) {
        const current = storedHlc.get(record.slot);
        if (current !== undefined && current > record.hlc) {
          superseded.push({ slot: record.slot, hlc: current });
          continue;
        }
        if (current !== undefined && current === record.hlc) continue;
        const blob = fromBase64url(record.blob);
        seq += 1;
        kept.push({
          pocketId: pocket.id,
          slot: fromBase64url(record.slot),
          epoch: record.epoch,
          hlc: record.hlc,
          deviceId: viewer.deviceId,
          seq,
          blob,
          size: blob.byteLength,
          updatedAt: now,
        });
      }

      if (kept.length > 0) {
        await tx
          .insert(syncRecords)
          .values(kept)
          .onConflictDoUpdate({
            target: [syncRecords.pocketId, syncRecords.slot],
            set: {
              epoch: sql`excluded.epoch`,
              hlc: sql`excluded.hlc`,
              deviceId: sql`excluded.device_id`,
              seq: sql`excluded.seq`,
              blob: sql`excluded.blob`,
              size: sql`excluded.size`,
              updatedAt: sql`excluded.updated_at`,
            },
          });
        await tx
          .update(pockets)
          .set({ lastSeq: seq })
          .where(sql`${pockets.id} = ${pocket.id}`);
      }
      // A restore can also land between this acknowledgement and its
      // echo on the next pull. Extend only the chain this sender knows.
      // A mismatched receipt must still force replay after the push.
      const next =
        receipt && (receipt === "initial" || receipt === device?.receipt)
          ? randomUUID()
          : undefined;
      if (next)
        await tx
          .update(devices)
          .set({ pullReceipt: next })
          .where(sql`${devices.id} = ${viewer.deviceId}`);
      return {
        response: {
          seq,
          superseded,
          ...(next ? { receipt: next } : {}),
          ...(part ? { verified: part.digest } : {}),
        },
        kept: kept.length,
        bytes: kept.reduce((sum, row) => sum + (row.size as number), 0),
      };
    }),
  );

  relayLog("push", {
    pocket: viewer.pocketId,
    device: viewer.deviceId,
    records: records.length,
    kept: result.kept,
    superseded: result.response.superseded.length,
    bytes: result.bytes,
    seq: result.response.seq,
  });
  return result.response;
}

/**
 * Only the request cursor proves that a page landed on the device. Crediting
 * the response before its local commit could let another device discard the
 * last copy. Hold the Pocket lock through the device update so a concurrent
 * switch to local mode cannot have its stopped marker cleared by this pull.
 */
export function pullForDevice(
  db: Db,
  viewer: DeviceViewer,
  after: number,
  receipt?: string,
) {
  return db.transaction(async (tx) => {
    // Lock in the same order as push/mode changes. A page receipt is
    // stored with the data snapshot on the server and with the cursor on
    // the client. A restored DB cannot predict a receipt issued later.
    if (receipt) {
      const [pocket] = await tx
        .select({ lastSeq: pockets.lastSeq, syncMode: pockets.syncMode })
        .from(pockets)
        .where(sql`${pockets.id} = ${viewer.pocketId}`)
        .for("share");
      requireSync(pocket);
      const [device] = await tx
        .select({ receipt: devices.pullReceipt, stopped: devices.stoppedAt })
        .from(devices)
        .where(sql`${devices.id} = ${viewer.deviceId}`)
        .for("update");
      if (!device || (device.stopped && (after !== 0 || receipt !== "initial")))
        throw syncOff();
      const replay =
        after > pocket.lastSeq ||
        (receipt === "initial" ? after > 0 : receipt !== device.receipt);
      const from = replay ? 0 : after;
      const page = await pullChanges(tx, viewer.pocketId, from);
      const next =
        replay || !device.receipt || page.seq !== from
          ? randomUUID()
          : device.receipt;
      await tx
        .update(devices)
        .set({
          pullReceipt: next,
          pulledSeq: from,
          ...(device.stopped ? { stoppedAt: null } : {}),
        })
        .where(sql`${devices.id} = ${viewer.deviceId}`);
      return {
        ...page,
        receipt: next,
        ...(replay ? { replay: true as const } : {}),
      };
    }
    const page = await pullChanges(tx, viewer.pocketId, after);
    if (after <= (page.head ?? page.seq)) {
      await tx
        .update(devices)
        .set({
          pulledSeq: after,
          ...(after === 0 ? { stoppedAt: null } : {}),
        })
        .where(sql`${devices.id} = ${viewer.deviceId}`);
    }
    return page;
  });
}

/**
 * `GET sync/changes?after=`: the rows whose `seq` is above `after`, in `seq`
 * order, up to the Pocket's `last_seq` as read first (a push committing
 * meanwhile waits for the next pull). `seq` is the last row's when the page
 * is full (`more`), else the Pocket's; a cursor ahead of the Pocket's gets
 * no rows and the Pocket's `seq`. `head` is the Pocket's `last_seq` on
 * every page (the first sync's progress). Refused while Cloud Sync is off.
 */
export async function pullChanges(
  db: Pick<Db, "select">,
  pocketId: Id,
  after: number,
  options: { limit?: number; maxBytes?: number } = {},
): Promise<SyncPullResponse> {
  const limit = options.limit ?? PULL_PAGE_RECORDS;
  const maxBytes = options.maxBytes ?? PULL_PAGE_BYTES;
  const [pocket] = await db
    .select({ syncMode: pockets.syncMode, lastSeq: pockets.lastSeq })
    .from(pockets)
    .where(sql`${pockets.id} = ${pocketId}`)
    .for("share");
  if (pocket?.syncMode !== "cloud") throw syncOff();

  // Bound the bytes read from PostgreSQL too. A single recovered row may
  // exceed the page budget and must then travel alone.
  const range = sql`${syncRecords.pocketId} = ${pocketId} and ${syncRecords.seq} > ${after}`;
  const sizes = await db
    .select({ seq: syncRecords.seq, size: syncRecords.size })
    .from(syncRecords)
    .where(sql`${range} and ${syncRecords.seq} <= ${pocket.lastSeq}`)
    .orderBy(syncRecords.seq)
    .limit(limit + 1);
  let bytes = 0;
  let count = 0;
  for (const row of sizes) {
    if (count && (count >= limit || bytes + row.size > maxBytes)) break;
    bytes += row.size;
    count++;
  }
  const last = sizes[count - 1];
  const more = count < sizes.length;
  const page = last
    ? await db
        .select({
          slot: syncRecords.slot,
          epoch: syncRecords.epoch,
          hlc: syncRecords.hlc,
          blob: syncRecords.blob,
        })
        .from(syncRecords)
        .where(sql`${range} and ${syncRecords.seq} <= ${last.seq}`)
        .orderBy(syncRecords.seq)
    : [];
  return {
    records: page.map((row) => ({
      slot: toBase64url(row.slot),
      epoch: row.epoch,
      hlc: row.hlc,
      blob: toBase64url(row.blob),
    })),
    seq: more && last ? last.seq : pocket.lastSeq,
    more,
    head: pocket.lastSeq,
  };
}
