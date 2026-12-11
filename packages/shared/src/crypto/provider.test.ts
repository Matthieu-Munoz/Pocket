import { describe, expect, it } from "vitest";
import { bytesToHex, hexToBytes, utf8Encode } from "./bytes";
import { flip, node as p } from "./test-helpers";
import { CryptoError } from "./types";
import { CRYPTO_VECTORS as V } from "./vectors";

async function rejects(promise: Promise<unknown>, reason: string) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(CryptoError);
  expect((error as CryptoError).reason).toBe(reason);
}

describe("webCryptoProvider", () => {
  it("HKDF-SHA-256 with a zero salt gives the vectors' record and slot keys", async () => {
    const dk = hexToBytes(V.dataKey);
    expect(bytesToHex(await p.hkdfSha256(dk, "pocket/record/v1", 32))).toBe(
      V.recordKey,
    );
    expect(bytesToHex(await p.hkdfSha256(dk, "pocket/slot/v1", 32))).toBe(
      V.slotKey,
    );
  });

  it("HMAC-SHA-256 gives the vectors' slot", async () => {
    const key = await p.importKey(hexToBytes(V.slotKey), "hmac");
    const mac = await p.hmacSha256(
      key,
      utf8Encode(`transaction:${V.record.id}`),
    );
    expect(mac).toHaveLength(32);
    expect(bytesToHex(mac.slice(0, 16))).toBe(V.record.slot);
  });

  it("AES-256-GCM opens the vectors' snapshot and seals it back byte for byte", async () => {
    const key = await p.importKey(hexToBytes(V.recordKey), "aes-gcm");
    const blob = hexToBytes(V.snapshot.blob);
    const aad = utf8Encode(V.snapshot.aad);
    const plain = await p.aesGcmOpen(
      key,
      blob.slice(0, 12),
      aad,
      blob.slice(12),
    );
    expect(new TextDecoder().decode(plain)).toBe(V.snapshot.plaintextJson);
    const sealed = await p.aesGcmSeal(
      key,
      hexToBytes(V.snapshot.nonce),
      aad,
      plain,
    );
    expect(bytesToHex(sealed)).toBe(V.snapshot.blob.slice(24));
  });

  it("aesGcmOpen throws tampered on a changed key, nonce, AAD, ciphertext or tag", async () => {
    const key = await p.importKey(hexToBytes(V.recordKey), "aes-gcm");
    const other = await p.importKey(hexToBytes(V.slotKey), "aes-gcm");
    const blob = hexToBytes(V.snapshot.blob);
    const nonce = blob.slice(0, 12);
    const sealed = blob.slice(12);
    const aad = utf8Encode(V.snapshot.aad);
    await rejects(p.aesGcmOpen(other, nonce, aad, sealed), "tampered");
    await rejects(p.aesGcmOpen(key, flip(nonce, 0), aad, sealed), "tampered");
    await rejects(p.aesGcmOpen(key, nonce, flip(aad, 3), sealed), "tampered");
    await rejects(p.aesGcmOpen(key, nonce, aad, flip(sealed, 5)), "tampered");
    await rejects(
      p.aesGcmOpen(key, nonce, aad, flip(sealed, sealed.length - 1)),
      "tampered",
    );
    await rejects(p.aesGcmOpen(key, nonce.slice(1), aad, sealed), "format");
    await rejects(p.aesGcmOpen(key, nonce, aad, sealed.slice(0, 15)), "format");
  });

  it("X25519: a PKCS#8 key gives its public key; both sides share the vectors' secret", async () => {
    const a = await p.x25519.importPrivateKey(
      hexToBytes(V.pairing.newDevicePkcs8),
    );
    const b = await p.x25519.importPrivateKey(
      hexToBytes(V.pairing.approverPkcs8),
    );
    expect(bytesToHex(a.publicKey)).toBe(V.pairing.newDevicePublicKey);
    expect(bytesToHex(b.publicKey)).toBe(V.pairing.approverPublicKey);
    expect(bytesToHex(await p.x25519.shared(a.privateKey, b.publicKey))).toBe(
      V.pairing.shared,
    );
    expect(bytesToHex(await p.x25519.shared(b.privateKey, a.publicKey))).toBe(
      V.pairing.shared,
    );
  });

  it("X25519: generated pairs agree; a malformed peer key is a format error", async () => {
    const a = await p.x25519.generate();
    const b = await p.x25519.generate();
    expect(a.publicKey).toHaveLength(32);
    expect(await p.x25519.shared(a.privateKey, b.publicKey)).toEqual(
      await p.x25519.shared(b.privateKey, a.publicKey),
    );
    await rejects(p.x25519.shared(a.privateKey, new Uint8Array(31)), "format");
    await rejects(p.x25519.importPrivateKey(new Uint8Array(48)), "format");
  });

  it("imported and generated keys are non-extractable handles", async () => {
    for (const use of ["aes-gcm", "hmac", "hkdf"] as const) {
      const key = await p.importKey(hexToBytes(V.dataKey), use);
      expect((key as unknown as CryptoKey).extractable).toBe(false);
    }
    const { privateKey } = await p.x25519.generate();
    expect((privateKey as unknown as CryptoKey).extractable).toBe(false);
    const imported = await p.x25519.importPrivateKey(
      hexToBytes(V.pairing.newDevicePkcs8),
    );
    expect((imported.privateKey as unknown as CryptoKey).extractable).toBe(
      false,
    );
    await rejects(p.importKey(new Uint8Array(16), "aes-gcm"), "format");
  });

  it("randomBytes: fresh bytes of the asked length, beyond getRandomValues' 64 KiB", () => {
    expect(p.randomBytes(0)).toHaveLength(0);
    const a = p.randomBytes(16);
    expect(a).toHaveLength(16);
    expect(a).not.toEqual(p.randomBytes(16));
    const big = p.randomBytes(70_000);
    expect(big).toHaveLength(70_000);
    expect(big.slice(66_000, 66_032).some((b) => b !== 0)).toBe(true);
  });
});
