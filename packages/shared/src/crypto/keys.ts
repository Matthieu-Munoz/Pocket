// The recovery key and the data key's envelope (design §6.1). Stub until the
// crypto lane's Task C2.
import type { CryptoProvider } from "./types";

/** HKDF-SHA-256 over the phrase's entropy, info `pocket/recovery/v1`. */
export function recoveryKeyOf(
  _p: CryptoProvider,
  _entropy: Uint8Array,
): Promise<Uint8Array> {
  throw new Error("not implemented");
}

/** `nonce ‖ AES-256-GCM(recoveryKey, dataKey, aad `pocket/recovery/v1|epoch`)`. */
export function wrapDataKey(
  _p: CryptoProvider,
  _recoveryKey: Uint8Array,
  _dataKey: Uint8Array,
  _epoch: number,
): Promise<Uint8Array> {
  throw new Error("not implemented");
}

/** The data key an envelope holds; throws `CryptoError` `tampered` for another phrase or epoch. */
export function unwrapDataKey(
  _p: CryptoProvider,
  _recoveryKey: Uint8Array,
  _envelope: Uint8Array,
  _epoch: number,
): Promise<Uint8Array> {
  throw new Error("not implemented");
}
