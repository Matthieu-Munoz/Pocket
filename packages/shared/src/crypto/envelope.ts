// Sealed records, keys and slots (design §6.1; Global Constraints). Stub
// until the crypto lane's Task C1.
import type { Id } from "../domain/primitives";
import type { LocalRecord, RecordKind } from "../local/types";
import type { CryptoProvider, PocketKeys, SealContext } from "./types";

/** The record and slot keys of one epoch's data key (HKDF `pocket/record/v1`, `pocket/slot/v1`). */
export function deriveKeys(
  _p: CryptoProvider,
  _dataKey: Uint8Array,
  _epoch: number,
): Promise<PocketKeys> {
  throw new Error("not implemented");
}

/** `HMAC-SHA-256(slotKey, kind ‖ ":" ‖ id)`, first 16 bytes. */
export function slotOf(
  _p: CryptoProvider,
  _keys: PocketKeys,
  _kind: RecordKind,
  _id: Id,
): Promise<Uint8Array> {
  throw new Error("not implemented");
}

/**
 * `nonce ‖ AES-256-GCM(recordKey, u32be(length) ‖ JSON(record) ‖ zeros to a
 * multiple of 64, aad)`, aad `pocket/v1|pocketId|slot hex|epoch|hlc`, a
 * random nonce (vectors.ts pins the layout).
 */
export function sealRecord(
  _p: CryptoProvider,
  _keys: PocketKeys,
  _ctx: SealContext,
  _record: LocalRecord,
): Promise<Uint8Array> {
  throw new Error("not implemented");
}

/**
 * The record a blob holds, JSON-parsed but not schema-checked: the store
 * checks it with `parseRecord` (quarantine `schema` or `version`). Throws
 * `CryptoError`: `tampered` when the tag fails, `format` when the bytes
 * or the padding are malformed.
 */
export function openRecord(
  _p: CryptoProvider,
  _keys: PocketKeys,
  _ctx: SealContext,
  _blob: Uint8Array,
): Promise<unknown> {
  throw new Error("not implemented");
}
