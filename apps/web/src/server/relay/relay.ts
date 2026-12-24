// The encrypted relay (local-first design §5.4, §7.2): one sealed row per
// slot, the newest by HLC, and a per-Pocket `seq` pulls page by. The server
// never parses a blob: it checks sizes, the epoch, the clock and the mode,
// compares HLCs as strings, and stores the bytes as they came. A push shows
// the key that sealed it (keys/proof.ts).
import "server-only";
import { randomUUID } from "node:crypto";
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
import { setDeadlines } from "@/server/deadlines";
import { devicesOffSide } from "@/server/keys/claims";
import { checkProof, isNew, recordKey, verifierOf } from "@/server/keys/proof";
import { checkSession, pocketWrite, type Tx } from "@/server/pocket/guard";
import {
  clockSkew,
  type DeviceViewer,
  deviceRevoked,
  fromBase64url,
  keyUnconfirmed,
  LocalFirstError,
  refused,
  requireSync,
  syncOff,
  toBase64url,
  tooLarge,
  withoutBlobs,
} from "./http";
import { relayLog } from "./log";
import { withRelaySlot } from "./slots";

const { devices, pockets, syncRecords, syncParts } = schema;

/** A pull page: at most 500 records and about 1 MB of blobs (never empty while rows remain). */
export const PULL_PAGE_RECORDS = 500;
export const PULL_PAGE_BYTES = 1024 * 1024;

/**
 * What the relay keeps for one Pocket: its records and unfinished uploads,
 * each row counted with some room for the row itself. A budget is a few MB,
 * twice that while its key changes.
 */
export const POCKET_QUOTA_BYTES = 256 * 1024 * 1024;
const ROW_BYTES = 256;
/**
 * What the devices that aren't on the envelope writer's side may keep there
 * together while the Pocket's key isn't confirmed (keys/claims.ts), so they
 * never fill it for those that are.
 */
export const SIDE_SHARE_BYTES = 32 * 1024 * 1024;

/** Refuses (too_large) a write that leaves the Pocket over its quota. */
async function checkQuota(tx: Tx, pocketId: Id): Promise<void> {
  const [row] = await tx.execute<{ bytes: string }>(
    sql`select (select coalesce(sum(size + ${ROW_BYTES}::int), 0) from sync_records where pocket_id = ${pocketId})
      + (select coalesce(sum(octet_length(blob) + ${ROW_BYTES}::int), 0) from sync_parts where pocket_id = ${pocketId}) as bytes`,
  );
  if (Number(row?.bytes ?? 0) > POCKET_QUOTA_BYTES) throw tooLarge();
}

/** Refuses (too_large) a write that leaves the devices `off` the writer's side over their share. */
async function checkShare(
  tx: Tx,
  pocketId: Id,
  off: ReadonlySet<Id>,
): Promise<void> {
  const ids = sql.join(
    [...off].map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  const [row] = await tx.execute<{ bytes: string }>(
    sql`select (select coalesce(sum(size + ${ROW_BYTES}::int), 0) from sync_records where pocket_id = ${pocketId} and device_id in (${ids}))
      + (select coalesce(sum(octet_length(blob) + ${ROW_BYTES}::int), 0) from sync_parts where pocket_id = ${pocketId} and device_id in (${ids})) as bytes`,
  );
  if (Number(row?.bytes ?? 0) > SIDE_SHARE_BYTES) throw tooLarge();
}

/**
 * Drops every Pocket's uploads left unfinished for a day, except rows in use
 * right now.
 */
async function dropOldParts(tx: Tx): Promise<void> {
  await tx.execute(
    sql`delete from sync_parts where (device_id, part) in (
      select device_id, part from sync_parts where created_at < now() - interval '1 day' for update skip locked)`,
  );
}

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
 * for an epoch that is neither the current nor the pending one
 * (epoch_stale), or without the proof of the key of each epoch it writes
 * (key_refused; a Pocket whose key isn't confirmed yet takes pushes under
 * its current epoch and notes what the device claims). Then each record is
 * kept only if its HLC beats the stored one's, and gets the next `seq`. A
 * pushed version older than the stored one comes back in `superseded` with
 * the stored HLC; the same version again (a retried push) is neither kept
 * nor superseded.
 */
export async function pushChanges(
  db: Db,
  viewer: DeviceViewer,
  records: SealedRecordWire[],
  now: Date = new Date(),
  part?: UploadPart,
  receipt?: string,
  proof?: string,
  signal?: AbortSignal,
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
  /** The size of the upload whose last part this is; its bytes stay in the database. */
  let assembled = 0;

  const result = await withoutBlobs("push", () =>
    pocketWrite(
      db,
      viewer,
      async (tx, { pocket, device }) => {
        requireSync(pocket);
        // A device whose copy froze when sync went off with another home
        // (`stopped_at`): its old budget never reaches the new one. It starts
        // a new copy first (`POST devices/key {restart}`).
        if (device.stoppedAt) throw syncOff();
        // A new Pocket's envelope comes before its first row: it is what
        // puts the Pocket's key on record.
        if (await isNew(tx, pocket)) throw keyUnconfirmed();
        const epochs = new Set(pushed.map((record) => record.epoch));
        if (part) epochs.add(part.epoch);
        for (const epoch of epochs) {
          const verifier = checkProof(pocket, epoch, proof);
          const shown = verifier ?? (proof ? verifierOf(proof) : null);
          if (shown) await recordKey(tx, pocket, device, shown);
        }

        // Read once the claim above is recorded. Null: no share to keep to.
        const others =
          pocket.keyVerifier === null ? await devicesOffSide(tx, pocket) : null;
        const off = others?.has(device.id) ? others : null;

        // Staging is scoped to the authenticated device. The Pocket lock
        // serializes restarts, mode changes, rotation and final publication.
        // The parts are joined and checked in the database, so an upload of
        // any size takes one part's memory here.
        const mine = sql`${syncParts.deviceId} = ${viewer.deviceId}`;
        if (part) {
          const { slot, hlc, epoch, count, index, digest } = part;
          const upload = JSON.stringify([slot, hlc, epoch, count, digest]);
          if (index === 0) {
            await tx.delete(syncParts).where(mine);
            await dropOldParts(tx);
          }
          const chunk = fromBase64url(part.blob);
          const last = index === count - 1;
          if (!last && chunk.length !== PART_BYTES) throw refused();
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
              set: { upload, blob: chunk, createdAt: sql`now()` },
            });
          if (!last) {
            await checkQuota(tx, pocket.id);
            if (off) await checkShare(tx, pocket.id, off);
            return {
              response: { seq: pocket.lastSeq, superseded: [], staged: index },
              kept: 0,
              bytes: 0,
            };
          }
          const [parts] = await tx.execute<{
            n: number;
            same: boolean;
            bytes: number;
          }>(
            sql`select count(*)::int as n, bool_and(upload = ${upload}) as same, sum(octet_length(blob))::int as bytes
            from sync_parts where device_id = ${viewer.deviceId}`,
          );
          if (
            parts?.n !== count ||
            !parts.same ||
            parts.bytes <= BLOB_MAX_BYTES
          ) {
            throw refused();
          }
          const [sum] = await tx.execute<{ digest: string }>(
            sql`select encode(sha256(string_agg(blob, ''::bytea order by part)), 'hex') as digest
            from sync_parts where device_id = ${viewer.deviceId}`,
          );
          if (
            sum?.digest !== Buffer.from(digest, "base64url").toString("hex")
          ) {
            throw refused();
          }
          pushed.push({
            slot: toBase64url(fromBase64url(slot)),
            epoch,
            hlc,
            blob: "",
          });
          assembled = parts.bytes;
        }
        const stored = await tx
          .select({
            slot: syncRecords.slot,
            hlc: syncRecords.hlc,
            size: syncRecords.size,
            deviceId: syncRecords.deviceId,
          })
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
        const storedSize = new Map(
          stored.map((row) => [toBase64url(row.slot), row.size]),
        );
        const offSize = new Map(
          stored
            .filter((row) => row.deviceId !== null && off?.has(row.deviceId))
            .map((row) => [toBase64url(row.slot), row.size]),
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
            size: assembled || blob.byteLength,
            updatedAt: now,
          });
        }

        if (kept.length > 0) {
          if (assembled) await publishParts(tx, kept[0], viewer.deviceId);
          else {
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
          }
          await tx
            .update(pockets)
            .set({ lastSeq: seq })
            .where(sql`${pockets.id} = ${pocket.id}`);
        }
        if (assembled) await tx.delete(syncParts).where(mine);
        // A push that makes the stored rows smaller always goes through.
        const growth = (before: Map<string, number>) =>
          kept.reduce(
            (sum, row) =>
              sum +
              row.size -
              (before.get(toBase64url(row.slot)) ?? -ROW_BYTES),
            0,
          );
        if (growth(storedSize) > 0) await checkQuota(tx, pocket.id);
        if (off && growth(offSize) > 0) await checkShare(tx, pocket.id, off);
        // A restore can also land between this acknowledgement and its
        // echo on the next pull. Extend only the chain this sender knows.
        // A mismatched receipt must still force replay after the push.
        const next =
          receipt && (receipt === "initial" || receipt === device.pullReceipt)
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
          bytes: kept.reduce((sum, row) => sum + row.size, 0),
        };
      },
      { signal },
    ),
  ).catch(async (error: unknown) => {
    // Full: nothing is written, but the key it showed stays on record, so
    // the operator sees it among the claims (scripts/confirm-key.ts).
    if (
      proof !== undefined &&
      error instanceof LocalFirstError &&
      error.code === "too_large"
    ) {
      await noteClaim(db, viewer, proof);
    }
    throw error;
  });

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

/** Records the key a refused push showed, in a Pocket whose key isn't confirmed. */
async function noteClaim(
  db: Db,
  viewer: DeviceViewer,
  proof: string,
): Promise<void> {
  try {
    await pocketWrite(db, viewer, async (tx, { pocket, device }) => {
      if (pocket.keyVerifier === null) {
        await recordKey(tx, pocket, device, verifierOf(proof));
      }
    });
  } catch {
    // The refusal is the answer; the next push shows the key again.
  }
}

/** Stores a finished upload as one row, its bytes joined in the database. */
async function publishParts(
  tx: Tx,
  row: typeof syncRecords.$inferInsert | undefined,
  deviceId: Id,
): Promise<void> {
  if (!row) return;
  await tx.execute(
    sql`insert into sync_records (pocket_id, slot, epoch, hlc, device_id, seq, blob, size, updated_at)
      select ${row.pocketId}, ${sql.param(row.slot, syncRecords.slot)}, ${row.epoch}, ${row.hlc}, ${deviceId}, ${row.seq},
        string_agg(blob, ''::bytea order by part), ${row.size}, now()
      from sync_parts where device_id = ${deviceId}
      on conflict (pocket_id, slot) do update set epoch = excluded.epoch, hlc = excluded.hlc,
        device_id = excluded.device_id, seq = excluded.seq, blob = excluded.blob,
        size = excluded.size, updated_at = excluded.updated_at`,
  );
}

/**
 * Only the request cursor proves that a page landed on the device. Crediting
 * the response before its local commit could let another device discard the
 * last copy. The Pocket stays locked through the device update, so a switch
 * to local mode waits for it.
 *
 * A pull changes the device's cursor and receipt, never what it may do: a
 * stopped device gets sync_off whatever cursor it asks from, until it says
 * its old copy is gone (`POST devices/key {restart}`); it then pulls from 0.
 */
export function pullForDevice(
  db: Db,
  viewer: DeviceViewer,
  after: number,
  receipt?: string,
  signal?: AbortSignal,
): Promise<PulledPage> {
  const pull = async (tx: Tx) => {
    await setDeadlines(tx);
    // Lock in the same order as push/mode changes. A page receipt is
    // stored with the data snapshot on the server and with the cursor on
    // the client. A restored DB cannot predict a receipt issued later.
    const [pocket] = await tx
      .select({ lastSeq: pockets.lastSeq, syncMode: pockets.syncMode })
      .from(pockets)
      .where(sql`${pockets.id} = ${viewer.pocketId}`)
      .for("share");
    const mine = sql`${devices.id} = ${viewer.deviceId}`;
    const [device] = await tx
      .select({
        receipt: devices.pullReceipt,
        stopped: devices.stoppedAt,
        revoked: devices.revokedAt,
      })
      .from(devices)
      .where(mine)
      .for("update");
    if (!device || device.revoked) throw deviceRevoked();
    await checkSession(tx, viewer);
    requireSync(pocket);
    if (device.stopped) throw syncOff();
    if (!receipt) {
      const { page, large } = await readPage(tx, viewer.pocketId, after, true);
      if (after <= (page.head ?? page.seq)) {
        await tx.update(devices).set({ pulledSeq: after }).where(mine);
      }
      return { page, large };
    }
    const replay =
      after > pocket.lastSeq ||
      (receipt === "initial" ? after > 0 : receipt !== device.receipt);
    const from = replay ? 0 : after;
    const { page, large } = await readPage(tx, viewer.pocketId, from, true);
    const next =
      replay || !device.receipt || page.seq !== from
        ? randomUUID()
        : device.receipt;
    await tx
      .update(devices)
      .set({ pullReceipt: next, pulledSeq: from })
      .where(mine);
    return {
      page: {
        ...page,
        receipt: next,
        ...(replay ? { replay: true as const } : {}),
      },
      large,
    };
  };
  return withRelaySlot(viewer.pocketId, () => db.transaction(pull), signal);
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
  return (await readPage(db, pocketId, after, false, options)).page;
}

/** A row over a whole page's bytes, alone on its page: sent in slices (`largeRowStream`). */
export type LargeRow = { slot: Uint8Array; seq: number };
/** `large`: the page's one record, whose `blob` is left empty here. */
export type PulledPage = { page: SyncPullResponse; large: LargeRow | null };

async function readPage(
  db: Pick<Db, "select">,
  pocketId: Id,
  after: number,
  leaveLarge: boolean,
  options: { limit?: number; maxBytes?: number } = {},
): Promise<PulledPage> {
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
  const large = leaveLarge && last !== undefined && last.size > maxBytes;
  const page = last
    ? await db
        .select({
          slot: syncRecords.slot,
          epoch: syncRecords.epoch,
          hlc: syncRecords.hlc,
          blob: large ? sql<Uint8Array>`''::bytea` : syncRecords.blob,
        })
        .from(syncRecords)
        .where(sql`${range} and ${syncRecords.seq} <= ${last.seq}`)
        .orderBy(syncRecords.seq)
    : [];
  return {
    page: {
      records: page.map((row) => ({
        slot: toBase64url(row.slot),
        epoch: row.epoch,
        hlc: row.hlc,
        blob: toBase64url(row.blob),
      })),
      seq: more && last ? last.seq : pocket.lastSeq,
      more,
      head: pocket.lastSeq,
    },
    large: large && page[0] ? { slot: page[0].slot, seq: last.seq } : null,
  };
}

/** The row or the caller's session changed while the row was being sent. */
export class PullCutError extends Error {
  constructor() {
    super("the row or session changed");
    // Next closes the connection without a log for this name; the route
    // writes its own line.
    this.name = "AbortError";
  }
}

/** A multiple of 3, so the slices' base64url joins into the whole's. */
export const PULL_SLICE_BYTES = 3 * 256 * 1024;

/**
 * The blob of `row` as base64url, read a slice at a time as the client takes
 * them: neither the row nor a connection is held meanwhile. Each slice is
 * its own short query, which also checks that the row is the version the
 * page announced and that the caller's session still runs; else the answer
 * is cut short, and the client pulls again.
 */
export async function* largeRowSlices(
  db: Db,
  viewer: DeviceViewer,
  row: LargeRow,
): AsyncGenerator<string> {
  for (let from = 1; ; from += PULL_SLICE_BYTES) {
    const [part] = await withoutBlobs("pull", () =>
      db
        .select({
          bytes: sql<Uint8Array>`substring(${syncRecords.blob} from ${from}::int for ${PULL_SLICE_BYTES}::int)`,
        })
        .from(syncRecords)
        .where(
          sql`${syncRecords.pocketId} = ${viewer.pocketId} and ${syncRecords.slot} = ${sql.param(row.slot, syncRecords.slot)} and ${syncRecords.seq} = ${row.seq}
            and exists (select 1 from sessions where id = ${viewer.sessionId} and expires_at > now())`,
        ),
    );
    if (!part) throw new PullCutError();
    if (part.bytes.byteLength > 0) yield toBase64url(part.bytes);
    if (part.bytes.byteLength < PULL_SLICE_BYTES) return;
  }
}
