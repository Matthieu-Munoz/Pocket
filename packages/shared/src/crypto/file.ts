// The `.pocket` backup file's sealed bytes (design §8.6), under the record
// key of the epoch it was made in:
//
//   file = "POCKET" 0x00 0x01 (8) ‖ nonce (12) ‖ AES-256-GCM(recordKey, plain, aad) ‖ tag (16)
//   aad  = UTF-8 "pocket/file/v1|pocketId|epoch"
//
// The magic lets a picker say "not a Pocket file" (`format`) before any key
// is tried; the AAD binds the file to its Pocket and epoch (`tampered`). What
// `plain` holds (the records, the recovery envelope) is the backup lane's.
import type { Id } from "../domain/primitives";
import { concatBytes, utf8Encode } from "./bytes";
import { checkEpoch } from "./envelope";
import { CryptoError, type CryptoProvider, type PocketKeys } from "./types";

const MAGIC = Uint8Array.of(0x50, 0x4f, 0x43, 0x4b, 0x45, 0x54, 0x00, 0x01);
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

function aadOf(pocketId: Id, epoch: number): Uint8Array {
  checkEpoch(epoch);
  return utf8Encode(`pocket/file/v1|${pocketId}|${epoch}`);
}

export async function sealFile(
  p: CryptoProvider,
  keys: PocketKeys,
  pocketId: Id,
  plain: Uint8Array,
): Promise<Uint8Array> {
  const aad = aadOf(pocketId, keys.epoch);
  const nonce = p.randomBytes(NONCE_BYTES);
  const sealed = await p.aesGcmSeal(keys.record, nonce, aad, plain);
  return concatBytes(MAGIC, nonce, sealed);
}

/** Throws `CryptoError`: `tampered` (another key, epoch or Pocket, a changed byte), `format` (truncated, not a Pocket file). */
export async function openFile(
  p: CryptoProvider,
  keys: PocketKeys,
  pocketId: Id,
  file: Uint8Array,
): Promise<Uint8Array> {
  if (
    file.length < MAGIC.length + NONCE_BYTES + TAG_BYTES ||
    MAGIC.some((b, i) => file[i] !== b)
  ) {
    throw new CryptoError("format", "crypto: not a Pocket file");
  }
  const start = MAGIC.length;
  return p.aesGcmOpen(
    keys.record,
    file.subarray(start, start + NONCE_BYTES),
    aadOf(pocketId, keys.epoch),
    file.subarray(start + NONCE_BYTES),
  );
}
