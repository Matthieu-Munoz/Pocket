// The typed API client for Client Components, and the message to show for its errors.
import {
  ApiError,
  createApiClient,
  ERROR_MESSAGES,
  type FetchLike,
} from "@pocket/shared";
import type { ApiOutcome } from "@/ui/pocket/online";
import { answered, reportApiRequest } from "@/ui/pocket/use-online";

/**
 * Wraps fetch so every API call reports whether the API answered: the web
 * turns offline when it stays silent for more than 10 s (useOnline).
 */
export function trackedFetch(
  inner: FetchLike,
  report: () => (outcome: ApiOutcome) => void = reportApiRequest,
): FetchLike {
  return async (url, init) => {
    const done = report();
    try {
      const res = await inner(url, init);
      done(answered(res.status) ? "answered" : "unanswered");
      return res;
    } catch (error) {
      done("unanswered");
      throw error;
    }
  };
}

export const api = createApiClient({
  baseUrl: "",
  fetch: trackedFetch((url, init) =>
    (globalThis as unknown as { fetch: FetchLike }).fetch(url, init),
  ),
});

/** The French message to show for a failed call. */
export function apiErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : ERROR_MESSAGES.network;
}
