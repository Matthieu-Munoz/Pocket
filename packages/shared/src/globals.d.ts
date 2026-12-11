// The few runtime globals the shared code uses, typed. The package runs on
// Node, browsers and React Native, so it takes neither the DOM lib nor Node's
// types: this is the subset of WHATWG Encoding and WebCrypto it relies on,
// which all three provide (Android through react-native-quick-crypto's
// installed global, spike 1). Declared to merge with lib.dom's, so a program
// that has both (the apps compile these sources with DOM) still compiles.
export {};

/** An algorithm and its parameters (`{ name: "AES-GCM", iv }`, `{ name: "HKDF", … }`). */
type CryptoParams = {
  readonly name: string;
  readonly [param: string]: unknown;
};
type Bytes = ArrayBuffer | ArrayBufferView;
type KeyFormat = "raw" | "pkcs8" | "spki";

declare global {
  interface TextEncoder {
    encode(input?: string): Uint8Array<ArrayBuffer>;
  }
  var TextEncoder: { prototype: TextEncoder; new (): TextEncoder };

  interface TextDecoderOptions {
    fatal?: boolean;
    ignoreBOM?: boolean;
  }
  interface TextDecoder {
    decode(input?: Bytes): string;
  }
  var TextDecoder: {
    prototype: TextDecoder;
    new (label?: string, options?: TextDecoderOptions): TextDecoder;
  };

  /** Opaque: a key never leaves the provider unwrapped. */
  interface CryptoKey {
    readonly extractable: boolean;
  }
  interface CryptoKeyPair {
    privateKey: CryptoKey;
    publicKey: CryptoKey;
  }
  interface SubtleCrypto {
    digest(algorithm: string | CryptoParams, data: Bytes): Promise<ArrayBuffer>;
    importKey(
      format: KeyFormat,
      keyData: Bytes,
      algorithm: string | CryptoParams,
      extractable: boolean,
      keyUsages: readonly string[],
    ): Promise<CryptoKey>;
    exportKey(format: KeyFormat, key: CryptoKey): Promise<ArrayBuffer>;
    generateKey(
      algorithm: string | CryptoParams,
      extractable: boolean,
      keyUsages: readonly string[],
    ): Promise<CryptoKey | CryptoKeyPair>;
    encrypt(
      algorithm: CryptoParams,
      key: CryptoKey,
      data: Bytes,
    ): Promise<ArrayBuffer>;
    decrypt(
      algorithm: CryptoParams,
      key: CryptoKey,
      data: Bytes,
    ): Promise<ArrayBuffer>;
    sign(
      algorithm: string | CryptoParams,
      key: CryptoKey,
      data: Bytes,
    ): Promise<ArrayBuffer>;
    deriveBits(
      algorithm: CryptoParams,
      baseKey: CryptoKey,
      length: number,
    ): Promise<ArrayBuffer>;
  }
  interface Crypto {
    readonly subtle: SubtleCrypto;
    getRandomValues<T extends ArrayBufferView>(array: T): T;
  }
  var crypto: Crypto;
}
