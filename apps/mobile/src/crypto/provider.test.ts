import { describe, expect, it, vi } from "vitest";

const quick = vi.hoisted(() => ({ install: vi.fn() }));
vi.mock("react-native-quick-crypto", () => quick);

const { cryptoProvider, installCrypto, utf8TextDecoder } = await import(
  "./provider"
);
// Counted before any test runs (mocks may be cleared between tests).
const installsAtImport = quick.install.mock.calls.length;

describe("the Android crypto provider", () => {
  it("installs QuickCrypto's global as soon as it is imported", () => {
    expect(installsAtImport).toBe(1);
  });

  it("leaves a native TextDecoder alone", () => {
    const own = class {};
    const target = { TextDecoder: own };
    expect(installCrypto(() => {}, target as never)).toBe("native");
    expect(target.TextDecoder).toBe(own);
  });

  it("gives a JS engine without TextDecoder a strict UTF-8 one over Buffer", () => {
    const target: { TextDecoder?: unknown; Buffer: typeof Buffer } = {
      Buffer,
    };
    const install = vi.fn();
    expect(installCrypto(install, target as never)).toBe("polyfill");
    expect(install).toHaveBeenCalledOnce();
    const Decoder = target.TextDecoder as typeof TextDecoder;
    const bytes = new TextEncoder().encode("Croquettes 🐶 é");
    expect(new Decoder().decode(bytes)).toBe("Croquettes 🐶 é");
    expect(new Decoder().decode(bytes.subarray(11))).toBe("🐶 é");
    expect(new Decoder("utf-8").decode()).toBe("");
    expect(() =>
      new Decoder("utf-8", { fatal: true }).decode(Uint8Array.of(0xff)),
    ).toThrow(TypeError);
    expect(new Decoder().decode(Uint8Array.of(0xff))).toBe("�");
    expect(utf8TextDecoder(Buffer)).toBeTypeOf("function");
  });

  it("is webCryptoProvider over the installed global: the vectors pass (Node's crypto standing in)", async () => {
    const { runCryptoSelfTest } = await import(
      "@pocket/shared/crypto/selftest"
    );
    const p = cryptoProvider();
    expect(cryptoProvider()).toBe(p);
    expect(await runCryptoSelfTest(p)).toMatchObject({ ok: true });
  });
});
