// The relay's fetch on the phone (device.ts): a call with no answer after
// the timeout fails as a network failure (the rows go again), the body
// included; the relay's `Date` is kept with when it came on the monotonic
// clock (the sync's clock check).
import type { ResponseLike } from "@pocket/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type ServerDate, timedFetch } from "./relay-fetch";

type Init = {
  method: string;
  headers: Record<string, string>;
  signal: AbortSignal;
};

const INIT = { method: "GET", headers: {} };

function response(
  text: (signal: AbortSignal) => Promise<string>,
  date: string | null = null,
) {
  return (_url: string, init: Init): Promise<ResponseLike> =>
    Promise.resolve({
      status: 200,
      ok: true,
      headers: { get: (name: string) => (name === "date" ? date : null) },
      text: () => text(init.signal),
    });
}

/** A body that comes only when aborted (then it fails, as fetch's does). */
const hangingBody = (signal: AbortSignal) =>
  new Promise<string>((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("aborted")));
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the relay's fetch", () => {
  it("times out a body that stops coming after the headers", async () => {
    const f = timedFetch({
      fetch: response(hangingBody),
      timeoutMs: 30_000,
      monoNow: () => 0,
      onDate: () => {},
    });
    const res = await f("https://pocket.test/api/sync", INIT);
    const body = res.text();
    const failed = expect(body).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(30_000);
    await failed;
  });

  it("times out a body even when the platform's read ignores the abort", async () => {
    const f = timedFetch({
      fetch: response(() => new Promise<string>(() => {})),
      timeoutMs: 30_000,
      monoNow: () => 0,
      onDate: () => {},
    });
    const res = await f("https://pocket.test/api/sync", INIT);
    const failed = expect(res.text()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(30_000);
    await failed;
  });

  it("times out headers that never come", async () => {
    const f = timedFetch({
      fetch: (_url, init) =>
        new Promise<ResponseLike>((_, reject) => {
          init.signal.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
      timeoutMs: 30_000,
      monoNow: () => 0,
      onDate: () => {},
    });
    const failed = expect(
      f("https://pocket.test/api/sync", INIT),
    ).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(30_000);
    await failed;
  });

  it("reads a body in time and leaves no timer behind", async () => {
    const f = timedFetch({
      fetch: response(async () => "{}"),
      timeoutMs: 30_000,
      monoNow: () => 0,
      onDate: () => {},
    });
    const res = await f("https://pocket.test/api/sync", INIT);
    expect(await res.text()).toBe("{}");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps the relay's Date with when it came on the monotonic clock", async () => {
    const seen: ServerDate[] = [];
    const date = "Sun, 13 Dec 2026 10:00:00 GMT";
    const f = timedFetch({
      fetch: response(async () => "{}", date),
      timeoutMs: 30_000,
      monoNow: () => 4_242,
      onDate: (d) => seen.push(d),
    });
    await (await f("https://pocket.test/api/sync", INIT)).text();
    expect(seen).toEqual([{ date, receivedAtMs: 4_242 }]);
  });
});

it.each(["invalid", "Tue, 31 Feb 2027 11:00:00 GMT", "2027-03-15"])(
  "does not capture an invalid HTTP date (%s)",
  async (date) => {
    const seen: ServerDate[] = [];
    const f = timedFetch({
      fetch: response(async () => "{}", date),
      timeoutMs: 30000,
      monoNow: () => 100,
      onDate: (d) => seen.push(d),
    });
    await (await f("/sync", INIT)).text();
    expect(seen).toEqual([]);
  },
);
