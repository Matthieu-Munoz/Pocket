// The `.pocket` backup file, sealed by the record key (design §8.6). Stub
// until the crypto lane (its interface names it; Task C2 with the envelopes).
import type { Id } from "../domain/primitives";
import type { CryptoProvider, PocketKeys } from "./types";

export function sealFile(
  _p: CryptoProvider,
  _keys: PocketKeys,
  _pocketId: Id,
  _plain: Uint8Array,
): Promise<Uint8Array> {
  throw new Error("not implemented");
}

/** Throws `CryptoError`: `tampered` (another key or Pocket), `format`. */
export function openFile(
  _p: CryptoProvider,
  _keys: PocketKeys,
  _pocketId: Id,
  _file: Uint8Array,
): Promise<Uint8Array> {
  throw new Error("not implemented");
}
