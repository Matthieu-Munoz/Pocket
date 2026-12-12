// The one CryptoProvider, over a WebCrypto `crypto`: browsers, Node, and
// Android through react-native-quick-crypto's installed global (spike 1).
// Keys are imported non-extractable and handed out as opaque handles; every
// failure of the platform's AES-GCM open is `tampered`, every malformed input
// `format`, and no error carries key bytes or plaintext.
import {
  CryptoError,
  type CryptoProvider,
  type KeyHandle,
  type KeyUse,
} from "./types";

/** A WebCrypto global (`globalThis.crypto`): its `subtle` and its CSPRNG. */
export type WebCrypto = Pick<Crypto, "subtle" | "getRandomValues">;

/** HKDF's salt: 32 zero bytes (the vectors' `hkdfSalt`). */
const ZERO_SALT = new Uint8Array(32);
/** X25519's base point, u = 9: the shared secret with it is the public key. */
const BASE_POINT = Uint8Array.from({ length: 32 }, (_, i) => (i === 0 ? 9 : 0));
/** The PKCS#8 prefix of a raw X25519 private key (RFC 8410). */
const X25519_PKCS8_PREFIX = Uint8Array.from([
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x04,
  0x22, 0x04, 0x20,
]);
/** `getRandomValues` fills at most 64 KiB a call. */
const RANDOM_CHUNK = 65_536;

const X25519 = { name: "X25519" } as const;

/**
 * The DOM lib (the apps compile these sources with it) wants bytes over an
 * `ArrayBuffer`; every array here is one (never a SharedArrayBuffer view).
 */
const own = (bytes: Uint8Array) => bytes as Uint8Array<ArrayBuffer>;
const toHandle = (key: CryptoKey): KeyHandle => key as unknown as KeyHandle;
const toKey = (handle: KeyHandle): CryptoKey => handle as unknown as CryptoKey;
const format = (what: string) => new CryptoError("format", `crypto: ${what}`);

function checkLength(bytes: Uint8Array, length: number, what: string) {
  if (bytes.length !== length) throw format(what);
}

export function webCryptoProvider(crypto: WebCrypto): CryptoProvider {
  const subtle = crypto.subtle;
  const encoder = new TextEncoder();

  async function importPublic(raw: Uint8Array): Promise<CryptoKey> {
    checkLength(raw, 32, "X25519 public key");
    try {
      return await subtle.importKey("raw", own(raw), X25519, true, []);
    } catch {
      throw format("X25519 public key");
    }
  }

  async function shared(privateKey: KeyHandle, peer: Uint8Array) {
    const pub = await importPublic(peer);
    try {
      const bits = await subtle.deriveBits(
        { name: "X25519", public: pub },
        toKey(privateKey),
        256,
      );
      return new Uint8Array(bits);
    } catch {
      // A low-order peer key gives an all-zero secret, which WebCrypto refuses.
      throw format("X25519 peer key");
    }
  }

  async function withPublic(privateKey: CryptoKey) {
    const handle = toHandle(privateKey);
    return { publicKey: await shared(handle, BASE_POINT), privateKey: handle };
  }

  const ALGORITHMS: Record<
    Exclude<KeyUse, "x25519">,
    [
      { name: string; hash?: string } | string,
      ("encrypt" | "decrypt" | "sign" | "deriveBits")[],
    ]
  > = {
    "aes-gcm": [{ name: "AES-GCM" }, ["encrypt", "decrypt"]],
    hmac: [{ name: "HMAC", hash: "SHA-256" }, ["sign"]],
    hkdf: ["HKDF", ["deriveBits"]],
  };

  return {
    randomBytes(n) {
      const out = new Uint8Array(n);
      for (let at = 0; at < n; at += RANDOM_CHUNK) {
        crypto.getRandomValues(
          out.subarray(at, Math.min(n, at + RANDOM_CHUNK)),
        );
      }
      return out;
    },

    async importKey(raw, use) {
      checkLength(raw, 32, "key length");
      const [algorithm, usages] = ALGORITHMS[use];
      return toHandle(
        await subtle.importKey("raw", own(raw), algorithm, false, usages),
      );
    },

    async aesGcmSeal(key, nonce, aad, plain) {
      checkLength(nonce, 12, "nonce length");
      const sealed = await subtle.encrypt(
        {
          name: "AES-GCM",
          iv: own(nonce),
          additionalData: own(aad),
          tagLength: 128,
        },
        toKey(key),
        own(plain),
      );
      return new Uint8Array(sealed);
    },

    async aesGcmOpen(key, nonce, aad, sealed) {
      checkLength(nonce, 12, "nonce length");
      if (sealed.length < 16) throw format("too short");
      try {
        const plain = await subtle.decrypt(
          {
            name: "AES-GCM",
            iv: own(nonce),
            additionalData: own(aad),
            tagLength: 128,
          },
          toKey(key),
          own(sealed),
        );
        return new Uint8Array(plain);
      } catch {
        throw new CryptoError("tampered");
      }
    },

    async hmacSha256(key, data) {
      return new Uint8Array(await subtle.sign("HMAC", toKey(key), own(data)));
    },

    async hkdfSha256(ikm, info, length) {
      const key = await subtle.importKey("raw", own(ikm), "HKDF", false, [
        "deriveBits",
      ]);
      const bits = await subtle.deriveBits(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: ZERO_SALT,
          info: encoder.encode(info),
        },
        key,
        length * 8,
      );
      return new Uint8Array(bits);
    },

    x25519: {
      async generate() {
        // The private key stays non-extractable; the public one is read
        // through the base point, so nothing is ever exported. The pair's
        // type is spelled out: packages that compile this file without
        // globals.d.ts (db, under Node's types) have no CryptoKeyPair.
        const pair = (await subtle.generateKey(X25519, false, [
          "deriveBits",
        ])) as { privateKey: CryptoKey; publicKey: CryptoKey };
        return withPublic(pair.privateKey);
      },

      async importPrivateKey(pkcs8) {
        checkLength(pkcs8, 48, "PKCS#8 length");
        if (X25519_PKCS8_PREFIX.some((b, i) => pkcs8[i] !== b)) {
          throw format("PKCS#8 prefix");
        }
        let key: CryptoKey;
        try {
          key = await subtle.importKey("pkcs8", own(pkcs8), X25519, false, [
            "deriveBits",
          ]);
        } catch {
          throw format("PKCS#8");
        }
        return withPublic(key);
      },

      shared,
    },
  };
}
