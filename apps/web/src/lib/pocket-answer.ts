// Whether a failed call was answered by Pocket. A proxy, a Wi-Fi sign-in page
// or a gateway answers 4xx too, and says nothing of what Pocket did.
import { ApiError, ERROR_CODES, ERROR_MESSAGES } from "@pocket/shared";

/**
 * True for an error body of Pocket's own: a code it sends, with its message.
 * The API client gives any other answer `ERROR_MESSAGES.network`, which no
 * refusal of Pocket's says.
 */
export const isPocketAnswer = (error: unknown): error is ApiError =>
  error instanceof ApiError &&
  error.status >= 400 &&
  error.message !== ERROR_MESSAGES.network &&
  (ERROR_CODES as readonly string[]).includes(error.code);
