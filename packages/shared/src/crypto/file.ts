// The `.pocket` backup file (design §8.6, screens/backup.md): the records,
// sealed under the record key of the epoch it was made in, and the recovery
// envelope of that epoch, so it opens on a new phone with only the 12 words.
// With Cloud Sync off the envelope exists nowhere else.
//
//   file     = magic (8) ‖ header (100) ‖ nonce (12) ‖ AES-256-GCM(recordKey, plain, aad) ‖ tag (16)
//   magic    = "POCKET" 0x00 0x01 (the last byte is the layout's version)
//   header   = pocketId (36, ASCII) ‖ u32be(epoch) (4) ‖ recovery envelope (60)
//   envelope = keys.ts's `wrapDataKey`: the epoch's data key under the recovery key
//   aad      = UTF-8 "pocket/file/v1|pocketId|epoch|envelope hex"
//
// The header is in clear: the envelope is already sealed under the recovery
// key, and the restore needs the Pocket and the epoch before it holds a key.
// The AAD binds every header byte to the body (`tampered` if one changes).
// The magic lets a picker say "not a Pocket file" (`format`) before any key
// is tried. What `plain` holds (the records) is the backup lane's.
// file.test.ts pins the layout byte for byte against raw WebCrypto.
import { type Id, idSchema } from "../domain/primitives";
import { bytesToHex, concatBytes, utf8Decode, utf8Encode } from "./bytes";
import { checkEpoch, deriveKeys } from "./envelope";
import { unwrapDataKey } from "./keys";
import { CryptoError, type CryptoProvider, type PocketKeys } from "./types";

const MAGIC = Uint8Array.of(0x50, 0x4f, 0x43, 0x4b, 0x45, 0x54, 0x00, 0x01);
const ID_BYTES = 36;
const EPOCH_BYTES = 4;
const ENVELOPE_BYTES = 60;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
/** pocketId, epoch and the recovery envelope. */
export const FILE_HEADER_BYTES = ID_BYTES + EPOCH_BYTES + ENVELOPE_BYTES;
const BODY_START = MAGIC.length + FILE_HEADER_BYTES;
const MAX_EPOCH = 0xffff_ffff;

const format = (what: string) => new CryptoError("format", `crypto: ${what}`);

/** What a backup file says in clear. */
export type FileHeader = {
  pocketId: Id;
  epoch: number;
  /** The recovery envelope of `epoch` (60 bytes). */
  envelope: Uint8Array;
};

/** What the restore gets from the file and the 12 words. */
export type RestoredFile = {
  pocketId: Id;
  epoch: number;
  /** The epoch's 32-byte data key: the device keeps it as its own. */
  dataKey: Uint8Array;
  keys: PocketKeys;
  plain: Uint8Array;
};

function checkId(pocketId: string): Id {
  const bytes = utf8Encode(pocketId);
  const parsed = idSchema.safeParse(pocketId);
  if (bytes.length !== ID_BYTES || !parsed.success) throw format("pocket id");
  return parsed.data;
}

function aadOf(header: FileHeader): Uint8Array {
  return utf8Encode(
    `pocket/file/v1|${header.pocketId}|${header.epoch}|${bytesToHex(header.envelope)}`,
  );
}

function headerBytes(header: FileHeader): Uint8Array {
  const out = new Uint8Array(FILE_HEADER_BYTES);
  out.set(utf8Encode(header.pocketId), 0);
  new DataView(out.buffer).setUint32(ID_BYTES, header.epoch);
  out.set(header.envelope, ID_BYTES + EPOCH_BYTES);
  return out;
}

/**
 * The file's clear header, read without a key (the restore screen reads it
 * before asking for the words). Throws `CryptoError` `format`: truncated, not
 * a Pocket file, or a header that can't be one.
 */
export function readFileHeader(file: Uint8Array): FileHeader {
  if (
    file.length < BODY_START + NONCE_BYTES + TAG_BYTES ||
    MAGIC.some((b, i) => file[i] !== b)
  ) {
    throw format("not a Pocket file");
  }
  const at = MAGIC.length;
  let text: string;
  try {
    text = utf8Decode(file.subarray(at, at + ID_BYTES));
  } catch {
    throw format("pocket id");
  }
  const pocketId = checkId(text);
  const epoch = new DataView(
    file.buffer,
    file.byteOffset,
    file.byteLength,
  ).getUint32(at + ID_BYTES);
  checkEpoch(epoch);
  const envelope = file.slice(
    at + ID_BYTES + EPOCH_BYTES,
    at + FILE_HEADER_BYTES,
  );
  return { pocketId, epoch, envelope };
}

/** The file of `plain` under `keys`, its header the Pocket and the recovery envelope of `keys.epoch`. */
export async function sealFile(
  p: CryptoProvider,
  keys: PocketKeys,
  header: { pocketId: Id; envelope: Uint8Array },
  plain: Uint8Array,
): Promise<Uint8Array> {
  checkEpoch(keys.epoch);
  if (keys.epoch > MAX_EPOCH) throw format("epoch");
  if (header.envelope.length !== ENVELOPE_BYTES) {
    throw format("envelope length");
  }
  const full: FileHeader = {
    pocketId: checkId(header.pocketId),
    epoch: keys.epoch,
    envelope: header.envelope,
  };
  const nonce = p.randomBytes(NONCE_BYTES);
  const sealed = await p.aesGcmSeal(keys.record, nonce, aadOf(full), plain);
  return concatBytes(MAGIC, headerBytes(full), nonce, sealed);
}

async function openBody(
  p: CryptoProvider,
  keys: PocketKeys,
  header: FileHeader,
  file: Uint8Array,
): Promise<Uint8Array> {
  if (keys.epoch !== header.epoch) {
    throw new CryptoError("tampered", "crypto: another epoch");
  }
  return p.aesGcmOpen(
    keys.record,
    file.subarray(BODY_START, BODY_START + NONCE_BYTES),
    aadOf(header),
    file.subarray(BODY_START + NONCE_BYTES),
  );
}

/**
 * The plaintext of a file, with the keys a device already holds; the caller
 * compares `readFileHeader(file).pocketId` with its own. Throws `CryptoError`:
 * `tampered` (another key or epoch, a changed byte of the header or the
 * body), `format` (truncated, not a Pocket file).
 */
export async function openFile(
  p: CryptoProvider,
  keys: PocketKeys,
  file: Uint8Array,
): Promise<Uint8Array> {
  return openBody(p, keys, readFileHeader(file), file);
}

/**
 * The restore with the 12 words: the recovery key (keys.ts's
 * `recoveryKeyOf`) opens the header's envelope, whose data key opens the
 * body. Throws `CryptoError`: `tampered` (words that don't open this file, a
 * changed byte), `format` (truncated, not a Pocket file).
 */
export async function openFileWithRecoveryKey(
  p: CryptoProvider,
  recoveryKey: Uint8Array,
  file: Uint8Array,
): Promise<RestoredFile> {
  const header = readFileHeader(file);
  const dataKey = await unwrapDataKey(
    p,
    recoveryKey,
    header.envelope,
    header.epoch,
  );
  const keys = await deriveKeys(p, dataKey, header.epoch);
  const plain = await openBody(p, keys, header, file);
  return {
    pocketId: header.pocketId,
    epoch: header.epoch,
    dataKey,
    keys,
    plain,
  };
}
