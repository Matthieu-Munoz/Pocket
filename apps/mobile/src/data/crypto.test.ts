import { describe, expect, it, vi } from "vitest";

const quick = vi.hoisted(() => ({ install: vi.fn() }));
vi.mock("react-native-quick-crypto", () => quick);

describe("@/data/crypto", () => {
  it("installs QuickCrypto's Web Crypto when the root layout imports it", async () => {
    await import("./crypto");
    expect(quick.install).toHaveBeenCalledTimes(1);
  });
});
