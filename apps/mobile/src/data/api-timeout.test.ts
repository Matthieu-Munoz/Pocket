// The app's shared client ends its calls (Réglages, the keys' calls, the
// update check): React Native's fetch never times out by itself, so a
// network that takes the request and drops it would spin for good. After
// 30 s the call fails as a network error, like the session's calls.
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("the app's API client", () => {
  it("fails a call the network never answers after 30 s", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(() => new Promise<never>(() => {}));
    vi.stubGlobal("fetch", fetch);
    const { api } = await import("./api");

    let settled: unknown = null;
    api.appRelease().then(
      () => {
        settled = "answered";
      },
      (error: unknown) => {
        settled = error;
      },
    );
    await vi.advanceTimersByTimeAsync(29_000);
    expect(fetch).toHaveBeenCalledOnce();
    expect(settled).toBeNull();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(settled).toMatchObject({ status: 0, code: "network" });
  });

  it("hands the same timed fetch to the keys' client", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<never>(() => {})),
    );
    const { apiFetch } = await import("./api");

    let failed = false;
    apiFetch("http://x/api/keys", { method: "GET", headers: {} }).catch(() => {
      failed = true;
    });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(failed).toBe(true);
  });
});
