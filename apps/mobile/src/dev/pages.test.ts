// The development doors are absent from a release build (local-first Global
// Constraints): in one, `__DEV__` is false and the bench flag unset, and no
// page loads. Each answer comes before its `require`, the line Metro drops
// from the release bundle (scripts/verify.sh checks the exported bundle):
// here a `require` would throw, so a null answer proves none ran.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cryptoSelfTestPage,
  devPairPage,
  seedLocalPage,
  storeBenchPage,
  viewsBenchPage,
} from "./pages";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the dev pages in a release build", () => {
  it("load none: the self-test, the pairing door, the seed, the store bench", () => {
    vi.stubGlobal("__DEV__", false);
    vi.stubEnv("EXPO_PUBLIC_POCKET_BENCH", "");
    expect(cryptoSelfTestPage()).toBeNull();
    expect(devPairPage()).toBeNull();
    expect(seedLocalPage()).toBeNull();
    expect(storeBenchPage()).toBeNull();
    expect(viewsBenchPage()).toBeNull();
  });

  it("the bench only with the emulator's flag, exactly 1", () => {
    vi.stubGlobal("__DEV__", false);
    vi.stubEnv("EXPO_PUBLIC_POCKET_BENCH", "true");
    expect(storeBenchPage()).toBeNull();
    expect(viewsBenchPage()).toBeNull();
  });
});
