// The backup file the web saves at step 2 of turning sync off (sync.md §
// Turning sync off: "Step 2 downloads the backup itself", the browser holding
// the whole budget). The `.pocket` layout is crypto's `sealFile` (the
// recovery envelope in clear, the body under the epoch's record key), so it
// opens on a new phone with the 12 words alone. The body is every record
// this browser holds, tombstones included, as JSON: what a restore puts back
// in a store (`BACKUP_FORMAT`, version 1).
import {
  type CryptoProvider,
  deriveKeys,
  type Id,
  type LocalRecord,
  type LocalState,
  RECORD_KINDS,
  sealFile,
} from "@pocket/shared";

/** The body's `format`: what a restore checks before it reads the records. */
export const BACKUP_FORMAT = "pocket-backup";

/** The body of a backup: JSON, UTF-8. */
export function backupBody(
  pocketId: Id,
  records: readonly LocalRecord[],
  madeAt: string,
): Uint8Array {
  return new TextEncoder().encode(
    JSON.stringify({ format: BACKUP_FORMAT, v: 1, pocketId, madeAt, records }),
  );
}

/** Every record of the state, tombstones included. */
export function allRecords(state: LocalState): LocalRecord[] {
  return RECORD_KINDS.flatMap((kind) => state.records(kind)) as LocalRecord[];
}

/** The `.pocket` file of `records` under the key's epoch, with its recovery envelope. */
export async function sealBackup(
  p: CryptoProvider,
  input: {
    pocketId: Id;
    key: { dataKey: Uint8Array; epoch: number };
    /** The recovery envelope of `key.epoch` (60 bytes). */
    envelope: Uint8Array;
    records: readonly LocalRecord[];
    madeAt: string;
  },
): Promise<Uint8Array> {
  const keys = await deriveKeys(p, input.key.dataKey, input.key.epoch);
  return sealFile(
    p,
    keys,
    { pocketId: input.pocketId, envelope: input.envelope },
    backupBody(input.pocketId, input.records, input.madeAt),
  );
}
