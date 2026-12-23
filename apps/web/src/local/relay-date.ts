// The relay's `Date` header for the leader tab's sync runner (R5): with
// nothing to push no `clock_skew` comes, so the runner checks the store's
// corrected clock against the relay's last answer before a pulled page lands
// and before the tombstone wipe (`sync.ts`), as the phone does.

import type { FetchLike } from "@pocket/shared";
import { relayDateMs } from "@pocket/shared";
import type { ServerDate } from "./sync";

export type DatedFetch = {
  fetch: FetchLike;
  /** The last answer's `Date` and when it came, on `monoNow`'s clock; null before one. */
  last: () => ServerDate | null;
};

/**
 * Wraps fetch so every answer's `Date` header is kept, with when it came on
 * a monotonic clock (`performance.now`): a browser clock changed meanwhile
 * can't hide the skew.
 */
export function datedFetch(
  inner: FetchLike,
  monoNow: () => number = () => performance.now(),
): DatedFetch {
  let last: ServerDate | null = null;
  return {
    fetch: async (url, init) => {
      const res = await inner(url, init);
      const date = res.headers.get("date");
      if (date && relayDateMs(date) !== null)
        last = { date, receivedAtMs: monoNow() };
      return res;
    },
    last: () => last,
  };
}
