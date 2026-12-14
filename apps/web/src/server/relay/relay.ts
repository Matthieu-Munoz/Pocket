// The encrypted relay (local-first design §5.4, §7.2): one sealed row per
// slot, the newest by HLC, and a per-Pocket `seq` pulls page by. The server
// never parses a blob: it checks sizes, the epoch, the clock and the mode,
// compares HLCs as strings, and stores the bytes as they came.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  BLOB_MAX_BYTES,
  base64urlBytes,
  CLOCK_SKEW_MAX_MS,
  hlcMillis,
  type Id,
  PUSH_MAX_RECORDS,
  type SealedRecordWire,
  type SyncPullResponse,
  type SyncPushResponse,
} from "@pocket/shared";
import {
  clockSkew,
  type DeviceViewer,
  epochStale,
  fromBase64url,
  requireSync,
  syncOff,
  toBase64url,
  tooLarge,
  withoutBlobs,
} from "./http";
import { relayLog } from "./log";

const { pockets, syncRecords } = schema;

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
 * every device (sync_off, requireSync), or for an epoch that is neither the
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
): Promise<SyncPushResponse> {
  checkPush(records, now);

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
      const epochs = new Set([pocket.keyEpoch, pocket.pendingKeyEpoch]);
      if (pushed.some((record) => !epochs.has(record.epoch))) {
        throw epochStale();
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
      return {
        response: { seq, superseded },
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
 * `GET sync/changes?after=`: the rows whose `seq` is above `after`, in `seq`
 * order, up to the Pocket's `last_seq` as read first (a push committing
 * meanwhile waits for the next pull). `seq` is the last row's when the page
 * is full (`more`), else the Pocket's; a cursor ahead of the Pocket's gets
 * no rows and the Pocket's `seq`. `head` is the Pocket's `last_seq` on
 * every page (the first sync's progress). Refused while Cloud Sync is off.
 */
export async function pullChanges(
  db: Db,
  pocketId: Id,
  after: number,
  options: { limit?: number; maxBytes?: number } = {},
): Promise<SyncPullResponse> {
  const limit = options.limit ?? PULL_PAGE_RECORDS;
  const maxBytes = options.maxBytes ?? PULL_PAGE_BYTES;
  const [pocket] = await db
    .select({ syncMode: pockets.syncMode, lastSeq: pockets.lastSeq })
    .from(pockets)
    .where(sql`${pockets.id} = ${pocketId}`);
  if (pocket?.syncMode !== "cloud") throw syncOff();

  const rows = await db
    .select({
      slot: syncRecords.slot,
      epoch: syncRecords.epoch,
      hlc: syncRecords.hlc,
      blob: syncRecords.blob,
      seq: syncRecords.seq,
    })
    .from(syncRecords)
    .where(
      sql`${syncRecords.pocketId} = ${pocketId} and ${syncRecords.seq} > ${after} and ${syncRecords.seq} <= ${pocket.lastSeq}`,
    )
    .orderBy(syncRecords.seq)
    .limit(limit + 1);

  const page: typeof rows = [];
  let bytes = 0;
  for (const row of rows.slice(0, limit)) {
    if (page.length > 0 && bytes + row.blob.byteLength > maxBytes) break;
    page.push(row);
    bytes += row.blob.byteLength;
  }
  const more = page.length < rows.length;
  const last = page.at(-1);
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
