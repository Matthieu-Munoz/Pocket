import { ApiError, ERROR_CODES, ERROR_MESSAGES } from "@pocket/shared";

const CODES: ReadonlySet<string> = new Set(ERROR_CODES);

/**
 * A 4xx with Pocket's own error body. Any other leaves the outcome unknown:
 * another's page on the way (the client gives it a code by its status, and
 * the sentence of a server that doesn't answer), or a code this app doesn't
 * know.
 */
export function pocketRefused(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    CODES.has(error.code) &&
    error.message !== ERROR_MESSAGES.network
  );
}
