// The crypto provider and the crypto lane's shared types (local-first plan,
// Task K1, Decisions: Lanes and contracts; design §6). Orchestrator-owned.
//
// Every function in `crypto/` takes a `CryptoProvider` first and nothing
// imports `crypto.subtle` directly. One implementation, `webCryptoProvider`,
// runs in browsers, Node and Android (react-native-quick-crypto's installed
// global `crypto`, spike 1). The values (algorithms, AAD, HKDF infos) are the
// Global Constraints'; `vectors.ts` is the contract, byte for byte.
import type { Id } from "../domain/primitives";
import type { DevicePlatform } from "../local/records";

/** What a key handle is for. */
export type KeyUse = "aes-gcm" | "hmac" | "hkdf" | "x25519";

declare const keyHandle: unique symbol;

/**
 * An opaque, non-extractable key (a WebCrypto `CryptoKey` underneath). Key
 * bytes never leave the provider once imported; a handle is never logged,
 * serialized or put in an error.
 */
export type KeyHandle = { readonly [keyHandle]: KeyUse };

/**
 * The six operations the design needs, over opaque handles. Every byte array
 * is a fresh copy the caller owns.
 */
export interface CryptoProvider {
  /** From the platform's CSPRNG (`crypto.getRandomValues`), never a fallback. */
  randomBytes(n: number): Uint8Array;
  /** A raw key as a non-extractable handle (32 bytes for every use here). */
  importKey(
    raw: Uint8Array,
    use: "aes-gcm" | "hmac" | "hkdf",
    extractable?: false,
  ): Promise<KeyHandle>;
  /** AES-256-GCM with a 12-byte nonce: ciphertext ‖ 16-byte tag. */
  aesGcmSeal(
    key: KeyHandle,
    nonce: Uint8Array,
    aad: Uint8Array,
    plain: Uint8Array,
  ): Promise<Uint8Array>;
  /** The reverse; throws `CryptoError` `tampered` when the tag fails (key, nonce, AAD or bytes changed). */
  aesGcmOpen(
    key: KeyHandle,
    nonce: Uint8Array,
    aad: Uint8Array,
    sealed: Uint8Array,
  ): Promise<Uint8Array>;
  hmacSha256(key: KeyHandle, data: Uint8Array): Promise<Uint8Array>;
  /** HKDF-SHA-256 with a salt of 32 zero bytes and `info` as UTF-8. */
  hkdfSha256(ikm: Uint8Array, info: string, length: 32): Promise<Uint8Array>;
  x25519: {
    /** A new key pair; `publicKey` raw (32 bytes). */
    generate(): Promise<{ publicKey: Uint8Array; privateKey: KeyHandle }>;
    /**
     * A private key from its PKCS#8 bytes (48 bytes: the fixed prefix
     * `302e020100300506032b656e04220420` then the 32-byte scalar), with its
     * public key: the vectors' fixed keys, and a device key a platform keeps
     * as bytes in its own key store.
     */
    importPrivateKey(
      pkcs8: Uint8Array,
    ): Promise<{ publicKey: Uint8Array; privateKey: KeyHandle }>;
    /** The 32-byte shared secret with a peer's raw public key. */
    shared(privateKey: KeyHandle, peer: Uint8Array): Promise<Uint8Array>;
  };
}

/**
 * `tampered`: authentication failed (wrong key, or any byte of the nonce,
 * ciphertext, tag or AAD changed). `format`: the bytes aren't shaped as
 * expected (too short, bad padding, bad length prefix, not JSON). The
 * message never holds key material or plaintext.
 */
export type CryptoErrorReason = "tampered" | "format";

export class CryptoError extends Error {
  readonly reason: CryptoErrorReason;

  constructor(reason: CryptoErrorReason, message?: string) {
    super(message ?? `crypto: ${reason}`);
    this.name = "CryptoError";
    this.reason = reason;
  }
}

/**
 * A recovery phrase that doesn't decode: `index` is the first word not in the
 * list (0–11), or null when every word is valid but the checksum fails (the
 * set is wrong, not one word).
 */
export class PhraseError extends Error {
  readonly index: number | null;

  constructor(index: number | null, message?: string) {
    super(message ?? (index === null ? "phrase: checksum" : "phrase: word"));
    this.name = "PhraseError";
    this.index = index;
  }
}

/** The keys derived from one epoch's data key (design §6.1). */
export type PocketKeys = {
  epoch: number;
  /** AES-256-GCM, HKDF info `pocket/record/v1`: records, the snapshot, backup files. */
  record: KeyHandle;
  /** HMAC-SHA-256, HKDF info `pocket/slot/v1`: slot ids. */
  slot: KeyHandle;
  /**
   * What shows the relay that this device holds the data key, HKDF info
   * `pocket/relay-proof/v1`, base64url. Sent with every write; the relay
   * keeps only its SHA-256 (`keyVerifier`). It opens nothing.
   */
  proof: string;
};

/** What binds a sealed record to its place (the AAD, with the epoch). */
export type SealContext = { pocketId: Id; slot: Uint8Array; hlc: string };

/** One device of the roster, as a pairing hands it over. */
export type RosterEntry = {
  deviceId: Id;
  platform: DevicePlatform;
  label: string;
  /** Raw X25519 public key (32 bytes). */
  publicKey: Uint8Array;
};

/** What a pairing hands the new device (design §6.4). */
export type Handover = {
  /** The 32-byte data key of `epoch`. */
  dataKey: Uint8Array;
  epoch: number;
  roster: RosterEntry[];
};

/** The new device's side of a pairing, kept in memory until it finishes. */
export type PairingStarted = {
  /** Chosen by the new device, sent with `POST pairings` and in the QR. */
  pairingId: Id;
  /** The code's text, as `parsePairingQr` reads it (pairing.ts). */
  qr: string;
  /** `S`, 16 bytes: travels only optically. */
  secret: Uint8Array;
  privateKey: KeyHandle;
  publicKey: Uint8Array;
};

/** The approving device's answer, `PUT` to the pairing. */
export type PairingAnswer = {
  ephemeralPublicKey: Uint8Array;
  sealed: Uint8Array;
};
