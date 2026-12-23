// The body of a `.pocket` backup (backup.md, design §8.6), written and read
// the same way by both apps: the web saves one when sync is turned off, the
// phone restores it. Every record is sealed as the relay holds it (slot,
// epoch, clock, blob), tombstones too, inside `sealFile`.
//
//   plain = UTF-8 JSON { v: 1, rows: [{ slot, epoch, hlc, blob }] }, the
//           byte fields base64url
//
// The first web builds wrote { format: "pocket-backup", v: 1, records }
// instead, the records themselves, and no phone could restore it. Those
// files exist, so the reader takes both; the writer writes rows only.
import type { Id } from "../domain/primitives";
import type { LocalRecord, SealedRow } from "../local/types";
import { base64urlToBytes, bytesToBase64url, utf8Encode } from "./bytes";
import { deriveKeys, sealRecord, slotOf } from "./envelope";
import { sealFile } from "./file";
import { CryptoError, type CryptoProvider, type PocketKeys } from "./types";

const BODY_VERSION = 1;
const SLOT_BYTES = 16;
/** The `format` of the first web builds' body. */
const WEB_RECORDS_FORMAT = "pocket-backup";

/** The key a backup is sealed with: the device's own. */
export type BackupKey = { pocketId: Id; epoch: number; dataKey: Uint8Array };

const format = (what: string) => new CryptoError("format", `backup: ${what}`);

/** The file's body: the rows as JSON. */
export function encodeBackupRows(rows: readonly SealedRow[]): Uint8Array {
  return utf8Encode(
    JSON.stringify({
      v: BODY_VERSION,
      rows: rows.map((r) => ({
        slot: bytesToBase64url(r.slot),
        epoch: r.epoch,
        hlc: r.hlc,
        blob: bytesToBase64url(r.blob),
      })),
    }),
  );
}

/** The records sealed as the relay holds them, under `keys`. */
async function sealRows(
  p: CryptoProvider,
  keys: PocketKeys,
  pocketId: Id,
  records: readonly LocalRecord[],
): Promise<SealedRow[]> {
  const rows: SealedRow[] = [];
  for (const record of records) {
    const slot = await slotOf(p, keys, record.kind, record.id);
    const blob = await sealRecord(
      p,
      keys,
      { pocketId, slot, hlc: record.hlc },
      record,
    );
    rows.push({ slot, epoch: keys.epoch, hlc: record.hlc, blob });
  }
  return rows;
}

/**
 * The file of `records` (every record, tombstones included) under `key`,
 * its header carrying `envelope`: the recovery envelope of `key.epoch`.
 * `asIs`: rows already sealed (the quarantine's), put in unchanged.
 */
export async function sealBackup(
  p: CryptoProvider,
  key: BackupKey,
  envelope: Uint8Array,
  records: readonly LocalRecord[],
  asIs: readonly SealedRow[] = [],
): Promise<Uint8Array> {
  const keys = await deriveKeys(p, key.dataKey, key.epoch);
  const rows = await sealRows(p, keys, key.pocketId, records);
  return sealFile(
    p,
    keys,
    { pocketId: key.pocketId, envelope },
    encodeBackupRows([...rows, ...asIs]),
  );
}

function bytesOf(value: unknown, what: string): Uint8Array {
  if (typeof value !== "string") throw format(what);
  try {
    return base64urlToBytes(value);
  } catch {
    throw format(what);
  }
}

function rowOf(raw: unknown): SealedRow {
  if (typeof raw !== "object" || raw === null) throw format("row");
  const r = raw as Record<string, unknown>;
  const slot = bytesOf(r.slot, "slot");
  if (slot.length !== SLOT_BYTES) throw format("slot length");
  if (
    typeof r.epoch !== "number" ||
    !Number.isSafeInteger(r.epoch) ||
    r.epoch < 1 ||
    typeof r.hlc !== "string"
  ) {
    throw format("row");
  }
  return { slot, epoch: r.epoch, hlc: r.hlc, blob: bytesOf(r.blob, "blob") };
}

/** What sealing a record needs; the store checks the rest, as it does a pull's. */
function recordOf(raw: unknown): LocalRecord {
  const r = raw as Partial<Record<"kind" | "id" | "hlc", unknown>> | null;
  if (
    typeof r !== "object" ||
    r === null ||
    typeof r.kind !== "string" ||
    typeof r.id !== "string" ||
    typeof r.hlc !== "string"
  ) {
    throw format("record");
  }
  return raw as LocalRecord;
}

/**
 * The rows an opened file's body holds, whichever app saved it. `key` is the
 * file's own: the first web builds' records are sealed under it here. Throws
 * `CryptoError` `format` when the body isn't a backup's.
 */
export async function readBackupRows(
  p: CryptoProvider,
  key: BackupKey,
  plain: Uint8Array,
): Promise<SealedRow[]> {
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(plain));
  } catch {
    throw format("not JSON");
  }
  if (typeof json !== "object" || json === null) throw format("not a body");
  const body = json as Record<string, unknown>;
  if (body.v !== BODY_VERSION) throw format("not a body");
  if (Array.isArray(body.rows)) return body.rows.map(rowOf);
  if (body.format === WEB_RECORDS_FORMAT && Array.isArray(body.records)) {
    const records = body.records.map(recordOf);
    const keys = await deriveKeys(p, key.dataKey, key.epoch);
    return sealRows(p, keys, key.pocketId, records);
  }
  throw format("not a body");
}
