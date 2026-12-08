import { describe, expect, it, vi } from "vitest";

vi.mock("expo-crypto", () => ({
  getRandomValues: <T extends Uint8Array>(a: T) => a.fill(7),
}));

const { installCrypto } = await import("./crypto");

describe("installCrypto", () => {
  it("gives a JS engine without Web Crypto a getRandomValues", () => {
    const target: { crypto?: { getRandomValues?: unknown } } = {};
    installCrypto(target as never);
    const fill = target.crypto?.getRandomValues as (a: Uint8Array) => void;
    const bytes = new Uint8Array(4);
    fill(bytes);
    expect([...bytes]).toEqual([7, 7, 7, 7]);
  });

  it("leaves an existing Web Crypto alone", () => {
    const own = (a: Uint8Array) => a;
    const target = { crypto: { getRandomValues: own } };
    installCrypto(target as never);
    expect(target.crypto.getRandomValues).toBe(own);
  });
});
