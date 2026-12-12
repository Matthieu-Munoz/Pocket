import { describe, expect, it } from "vitest";
import {
  base64urlToBytes,
  bytesToBase64url,
  bytesToHex,
  concatBytes,
  hexToBytes,
  utf8Decode,
  utf8Encode,
} from "./bytes";
import { CryptoError } from "./types";
import { CRYPTO_VECTORS as V } from "./vectors";

describe("bytes", () => {
  it("hex round trip; a bad hex string is a format error", () => {
    expect(bytesToHex(Uint8Array.of(0, 15, 255))).toBe("000fff");
    expect([...hexToBytes("000fff")]).toEqual([0, 15, 255]);
    expect(() => hexToBytes("0g")).toThrow(CryptoError);
    expect(() => hexToBytes("abc")).toThrow(CryptoError);
  });

  it("base64url without padding, as the QR and the relay write it", () => {
    // The vectors' QR, written by Node's Buffer.
    const [, , , , publicKey, secret] = V.pairing.qr.split(":");
    expect(publicKey).toBe(
      bytesToBase64url(hexToBytes(V.pairing.newDevicePublicKey)),
    );
    expect(secret).toBe(bytesToBase64url(hexToBytes(V.pairing.secret)));
    expect(bytesToBase64url(Uint8Array.of(0xfb, 0xff))).toBe("-_8");
    for (let n = 0; n < 40; n++) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
      const text = bytesToBase64url(b);
      expect(text).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(text).toHaveLength(Math.ceil((n * 4) / 3));
      expect(base64urlToBytes(text)).toEqual(b);
    }
    expect(() => base64urlToBytes("a+b/")).toThrow(CryptoError);
    expect(() => base64urlToBytes("a")).toThrow(CryptoError);
    expect(() => base64urlToBytes("AB==")).toThrow(CryptoError);
  });

  it("concat and UTF-8; a bad sequence is a format error", () => {
    expect([...concatBytes(Uint8Array.of(1), Uint8Array.of(2, 3))]).toEqual([
      1, 2, 3,
    ]);
    expect(utf8Decode(utf8Encode("Croquettes 🐶 é"))).toBe("Croquettes 🐶 é");
    expect(() => utf8Decode(Uint8Array.of(0xff, 0xfe))).toThrow(CryptoError);
  });
});
