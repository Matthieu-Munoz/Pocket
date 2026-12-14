// The sealed snapshot (plan, Decisions: spike 2): the whole state, tombstones
// included, as one blob sealed by the record key. Cold start opens it, then
// replays only the journal rows written after its `journalSeq`. AAD
// `pocket/snapshot/v1|pocketId|epoch|journalSeq|recordVersions`; not padded,
// not zod-parsed on open (this device wrote it after validating every record
// in it, and its tag authenticates it). `crypto/vectors.ts` pins the layout.
import {
  CryptoError,
  type CryptoProvider,
  type PocketKeys,
} from "../crypto/types";
import type { Id } from "../domain/primitives";
import { recordVersionsKey } from "./records";
import type { LocalRecord, SealedSnapshot } from "./types";

const NONCE = 12;
const TAG = 16;

export function snapshotAad(
  pocketId: Id,
  epoch: number,
  journalSeq: number,
  recordVersions: string,
): Uint8Array {
  return new TextEncoder().encode(
    `pocket/snapshot/v1|${pocketId}|${epoch}|${journalSeq}|${recordVersions}`,
  );
}

/** `nonce ‖ AES-256-GCM(recordKey, JSON(records), aad)`, a random nonce. */
export async function sealSnapshot(
  p: CryptoProvider,
  keys: PocketKeys,
  pocketId: Id,
  journalSeq: number,
  records: readonly LocalRecord[],
): Promise<SealedSnapshot> {
  const recordVersions = recordVersionsKey();
  const nonce = p.randomBytes(NONCE);
  const sealed = await p.aesGcmSeal(
    keys.record,
    nonce,
    snapshotAad(pocketId, keys.epoch, journalSeq, recordVersions),
    new TextEncoder().encode(JSON.stringify(records)),
  );
  const blob = new Uint8Array(NONCE + sealed.length);
  blob.set(nonce, 0);
  blob.set(sealed, NONCE);
  return { journalSeq, epoch: keys.epoch, recordVersions, blob };
}

/**
 * The records a snapshot holds, or null when it can't serve these keys and
 * this app (another epoch, other record versions). Throws `CryptoError`:
 * `tampered` when its tag fails, `format` when the bytes aren't a snapshot.
 */
export async function openSnapshot(
  p: CryptoProvider,
  keys: PocketKeys,
  pocketId: Id,
  snapshot: SealedSnapshot,
): Promise<LocalRecord[] | null> {
  if (
    snapshot.epoch !== keys.epoch ||
    snapshot.recordVersions !== recordVersionsKey()
  ) {
    return null;
  }
  const blob = snapshot.blob;
  if (blob.length < NONCE + TAG) throw new CryptoError("format");
  // Views, not copies: the body is the whole state (megabytes at launch).
  const plain = await p.aesGcmOpen(
    keys.record,
    blob.subarray(0, NONCE),
    snapshotAad(
      pocketId,
      snapshot.epoch,
      snapshot.journalSeq,
      snapshot.recordVersions,
    ),
    blob.subarray(NONCE),
  );
  let records: unknown;
  try {
    // Straight from the decrypted bytes; still strict, so bytes that aren't
    // UTF-8 are a format error, never a record with U+FFFD in it.
    records = JSON.parse(utf8().decode(plain));
  } catch {
    throw new CryptoError("format");
  }
  if (!Array.isArray(records)) throw new CryptoError("format");
  return records as LocalRecord[];
}

let decoder: TextDecoder | null = null;
/** One strict decoder, made on first use (the app installs `TextDecoder` at launch where the engine has none). */
function utf8(): TextDecoder {
  decoder ??= new TextDecoder("utf-8", { fatal: true });
  return decoder;
}
