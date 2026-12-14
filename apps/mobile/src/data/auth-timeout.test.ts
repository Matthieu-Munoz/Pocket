// The session's calls end (screens/sign-in.md): a network that takes the
// request and never answers (a Wi-Fi that drops the packets; on the emulator,
// Android 17 blocking 10.0.2.2 for a debug build without the local network
// permission) fails the sign-in as a network error after the timeout, instead
// of holding _Continuer avec Google_ busy for good.
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("expo-secure-store", () => ({}));
vi.mock("expo-crypto", () => ({}));
vi.mock("../../modules/google-sign-in", () => ({
  signInWithGoogle: vi.fn(),
  clearGoogleCredential: vi.fn(),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the app's session client", () => {
  it("fails a sign-in the network never answers after 30 s", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(() => new Promise<never>(() => {}));
    vi.stubGlobal("fetch", fetch);
    const { auth } = await import("./auth");

    let settled: unknown = null;
    void auth.signInDev("dev@example.test").then((result) => {
      settled = result;
    });
    await vi.advanceTimersByTimeAsync(29_000);
    expect(fetch).toHaveBeenCalledOnce();
    expect(settled).toBeNull();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(settled).toMatchObject({
      ok: false,
      reason: "server",
      error: { status: 0, code: "network" },
    });
  });
});
