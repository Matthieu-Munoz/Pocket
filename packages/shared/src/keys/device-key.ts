// A device's own X25519 pair (local-first design §5.4, §6.6): registered
// with `POST devices`, carried by its pairing code so the approving phone
// names it by its label, and the key a future rotation wraps the new data
// key to. The private half is made and kept on the device only, as its
// PKCS#8 bytes in the platform's key store (SecureStore, the browser's
// sealed IndexedDB), and opened as a non-extractable handle.
import type { CryptoProvider, KeyHandle } from "../crypto/types";

/** The fixed PKCS#8 prefix of an X25519 private key (RFC 8410). */
const PKCS8_PREFIX = Uint8Array.from([
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x04,
  0x22, 0x04, 0x20,
]);

export type DeviceKeyPair = { publicKey: Uint8Array; privateKey: KeyHandle };

/** A new pair: its PKCS#8 bytes to keep, and the pair opened. */
export async function newDeviceKey(
  p: CryptoProvider,
): Promise<DeviceKeyPair & { pkcs8: Uint8Array }> {
  const pkcs8 = new Uint8Array(PKCS8_PREFIX.length + 32);
  pkcs8.set(PKCS8_PREFIX);
  pkcs8.set(p.randomBytes(32), PKCS8_PREFIX.length);
  const pair = await p.x25519.importPrivateKey(pkcs8);
  return { ...pair, pkcs8 };
}

/** The kept pair, opened again from its PKCS#8 bytes. */
export function openDeviceKey(
  p: CryptoProvider,
  pkcs8: Uint8Array,
): Promise<DeviceKeyPair> {
  return p.x25519.importPrivateKey(pkcs8);
}
