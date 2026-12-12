import { describe, expect, it } from "vitest";
import { runCryptoSelfTest } from "./selftest";
import { node } from "./test-helpers";
import type { CryptoProvider } from "./types";

describe("runCryptoSelfTest", () => {
  it("passes every vector on Node's WebCrypto", async () => {
    const result = await runCryptoSelfTest(node);
    expect(result).toEqual({
      ok: true,
      passed: result.checks.length,
      checks: expect.any(Array),
    });
    expect(result.checks.length).toBeGreaterThanOrEqual(20);
    expect(new Set(result.checks).size).toBe(result.checks.length);
  });

  it("names the first mismatch", async () => {
    const wrongHkdf: CryptoProvider = {
      ...node,
      hkdfSha256: async (ikm, info, length) => {
        const out = await node.hkdfSha256(ikm, info, length);
        out[0] = (out[0] as number) ^ 1;
        return out;
      },
    };
    const result = await runCryptoSelfTest(wrongHkdf);
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ first: "hkdf record key", passed: 0 });
  });

  it("a provider that never refuses a changed byte fails on tampering", async () => {
    const trusting: CryptoProvider = {
      ...node,
      aesGcmOpen: async () => new Uint8Array(64),
    };
    const result = await runCryptoSelfTest(trusting);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.first).toMatch(/open|tamper/);
  });

  it("a check that throws is a mismatch, with its error's name only", async () => {
    const broken: CryptoProvider = {
      ...node,
      randomBytes: () => {
        throw new TypeError("no CSPRNG");
      },
    };
    const result = await runCryptoSelfTest(broken);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("TypeError");
  });
});
