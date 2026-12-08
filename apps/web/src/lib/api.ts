// The typed API client for Client Components, and the message to show for its errors.
import { ApiError, createApiClient, ERROR_MESSAGES } from "@pocket/shared";

export const api = createApiClient({ baseUrl: "" });

/** The French message to show for a failed call. */
export function apiErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : ERROR_MESSAGES.network;
}
