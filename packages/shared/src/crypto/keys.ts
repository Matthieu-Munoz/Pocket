// The recovery key and the data key's envelope (design §6.1), as the
// vectors pin them:
//
//   recoveryKey = HKDF-SHA-256(entropy, "pocket/recovery/v1")
//   envelope    = nonce (12) ‖ AES-256-GCM(recoveryKey, dataKey, aad) ‖ tag (16)
//   aad         = UTF-8 "pocket/recovery/v1|epoch"
//
// A new phrase rewraps the data key; nothing is re-encrypted.
import { concatBytes, utf8Encode } from "./bytes";
import { checkEpoch } from "./envelope";
import { CryptoError, type CryptoProvider } from "./types";

const INFO = "pocket/recovery/v1";
const NONCE_BYTES = 12;
const KEY_BYTES = 32;
const ENVELOPE_BYTES = NONCE_BYTES + KEY_BYTES + 16;

const format = (what: string) => new CryptoError("format", `crypto: ${what}`);
const aadOf = (epoch: number) => {
  checkEpoch(epoch);
  return utf8Encode(`${INFO}|${epoch}`);
};

/** HKDF-SHA-256 over the phrase's 16 bytes of entropy, info `pocket/recovery/v1`. */
export async function recoveryKeyOf(
  p: CryptoProvider,
  entropy: Uint8Array,
): Promise<Uint8Array> {
  if (entropy.length !== 16) throw format("entropy length");
  return p.hkdfSha256(entropy, INFO, 32);
}

/** `nonce ‖ AES-256-GCM(recoveryKey, dataKey, aad `pocket/recovery/v1|epoch`)`, a random nonce. */
export async function wrapDataKey(
  p: CryptoProvider,
  recoveryKey: Uint8Array,
  dataKey: Uint8Array,
  epoch: number,
): Promise<Uint8Array> {
  if (dataKey.length !== KEY_BYTES) throw format("data key length");
  const aad = aadOf(epoch);
  const key = await p.importKey(recoveryKey, "aes-gcm");
  const nonce = p.randomBytes(NONCE_BYTES);
  return concatBytes(nonce, await p.aesGcmSeal(key, nonce, aad, dataKey));
}

/** The data key an envelope holds; throws `CryptoError` `tampered` for another phrase or epoch. */
export async function unwrapDataKey(
  p: CryptoProvider,
  recoveryKey: Uint8Array,
  envelope: Uint8Array,
  epoch: number,
): Promise<Uint8Array> {
  if (envelope.length !== ENVELOPE_BYTES) throw format("envelope length");
  const aad = aadOf(epoch);
  const key = await p.importKey(recoveryKey, "aes-gcm");
  return p.aesGcmOpen(
    key,
    envelope.subarray(0, NONCE_BYTES),
    aad,
    envelope.subarray(NONCE_BYTES),
  );
}
