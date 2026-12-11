// The one CryptoProvider, over a WebCrypto `crypto`: browsers, Node, and
// Android through react-native-quick-crypto's installed global (spike 1).
// Stub until the crypto lane's Task C1.
import type { CryptoProvider } from "./types";

/** A WebCrypto global (`globalThis.crypto`), typed loosely: the shared lib has no DOM types. */
export type WebCrypto = {
  readonly subtle: object;
  getRandomValues<T extends Uint8Array>(array: T): T;
};

export function webCryptoProvider(_crypto: WebCrypto): CryptoProvider {
  throw new Error("not implemented");
}
