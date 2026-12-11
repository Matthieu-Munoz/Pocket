// The globals `globals.d.ts` types, used as the shared code uses them: these
// compile only because of that file (the package has no DOM or Node types).
import { describe, expect, it } from "vitest";
import { CRYPTO_VECTORS } from "./crypto/vectors";

const hex = (b: ArrayBuffer) =>
  Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join(
    "",
  );

describe("runtime globals", () => {
  it("TextEncoder and TextDecoder round-trip UTF-8", () => {
    const bytes = new TextEncoder().encode("Côurses à 42,50 €");
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBe(21);
    expect(new TextDecoder().decode(bytes)).toBe("Côurses à 42,50 €");
  });

  it("crypto.subtle digests, crypto.getRandomValues fills", async () => {
    const abc = new TextEncoder().encode("abc");
    expect(hex(await crypto.subtle.digest("SHA-256", abc))).toBe(
      CRYPTO_VECTORS.sha256abc,
    );
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    expect(nonce).toHaveLength(12);
  });
});
