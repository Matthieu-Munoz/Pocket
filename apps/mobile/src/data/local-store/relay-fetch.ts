// The relay's fetch on the phone (device.ts wires it to the global fetch):
// a call with no answer within `timeoutMs` fails as a network failure, the
// body's read included (a body that stops half-way would otherwise hold the
// sync forever), so the rows go again. The relay's `Date` header is handed
// on with when it came on a monotonic clock (the phone's since-boot clock):
// the age of that time can't be hidden by the phone's clock changing or by
// deep sleep meanwhile.

import type { FetchLike, ResponseLike } from "@pocket/shared";
import { relayDateMs } from "@pocket/shared";

/** The relay's last `Date` and when it came, on the monotonic clock. */
export type ServerDate = { date: string; receivedAtMs: number };

type Init = Parameters<FetchLike>[1] & { signal: AbortSignal };

export type TimedFetchOptions = {
  fetch: (url: string, init: Init) => Promise<ResponseLike>;
  timeoutMs: number;
  /** A monotonic clock, ms, that counts through deep sleep. */
  monoNow: () => number;
  onDate: (date: ServerDate) => void;
};

export function timedFetch(options: TimedFetchOptions): FetchLike {
  return async (url, init) => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        abort.abort();
        reject(new Error("relay: no answer in time"));
      }, options.timeoutMs);
    });
    // Read by whichever of the two races is still waiting.
    timedOut.catch(() => {});
    const done = () => clearTimeout(timer);

    let res: ResponseLike;
    try {
      res = await Promise.race([
        options.fetch(url, { ...init, signal: abort.signal }),
        timedOut,
      ]);
    } catch (error) {
      done();
      throw error;
    }
    const date = res.headers.get("date");
    if (date && relayDateMs(date) !== null)
      options.onDate({ date, receivedAtMs: options.monoNow() });
    return {
      status: res.status,
      ok: res.ok,
      headers: res.headers,
      // The timer keeps running over the body, and stops once it is read.
      text: () => Promise.race([res.text(), timedOut]).finally(done),
    };
  };
}
