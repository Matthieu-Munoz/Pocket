// Test helpers for the crypto lane's tests (not exported by the package):
// the Node WebCrypto provider, and a provider whose randomness is fixed so a
// seal can be compared with the vectors byte for byte.
import { hexToBytes } from "./bytes";
import { webCryptoProvider } from "./provider";
import type { CryptoProvider } from "./types";

export const node: CryptoProvider = webCryptoProvider(crypto);

/** `p` with `randomBytes` answering `hex` in turn (then the real thing). */
export function fixedRandom(
  p: CryptoProvider,
  ...hex: string[]
): CryptoProvider {
  const queue = hex.map(hexToBytes);
  return {
    ...p,
    randomBytes: (n) => {
      const next = queue.shift();
      if (!next) return p.randomBytes(n);
      if (next.length !== n)
        throw new Error(`asked ${n} bytes, fixed ${next.length}`);
      return next;
    },
  };
}

/** A copy of `bytes` with one bit of byte `at` flipped. */
export function flip(bytes: Uint8Array, at: number): Uint8Array {
  const out = bytes.slice();
  out[at] = (out[at] as number) ^ 1;
  return out;
}
