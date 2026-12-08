// What the login screen shows after a failed attempt (screens/login.md § States).
import { ApiError, ERROR_MESSAGES, rateLimitedMessage } from "@pocket/shared";
import { COPY } from "./copy";

export type LoginFeedback = {
  /** Under the field, with the field in its error state. */
  fieldError: string | null;
  /** Under the button: the server didn't answer. */
  belowButton: string | null;
  buttonLabel: typeof COPY.login.submit | typeof COPY.login.retry;
  /** Too many attempts: the button stays disabled this long. */
  lockedForSeconds: number | null;
};

export const IDLE: LoginFeedback = {
  fieldError: null,
  belowButton: null,
  buttonLabel: COPY.login.submit,
  lockedForSeconds: null,
};

/** The rate limiter's window when the server sends no Retry-After. */
const DEFAULT_LOCK_SECONDS = 300;

export function loginFeedback(error: unknown): LoginFeedback {
  if (error instanceof ApiError) {
    if (error.code === "invalid" || error.code === "bad_password")
      return { ...IDLE, fieldError: error.message };
    if (error.code === "rate_limited") {
      const seconds = error.retryAfterSeconds ?? DEFAULT_LOCK_SECONDS;
      return {
        ...IDLE,
        fieldError: rateLimitedMessage(seconds),
        lockedForSeconds: seconds,
      };
    }
  }
  return {
    ...IDLE,
    belowButton: ERROR_MESSAGES.network,
    buttonLabel: COPY.login.retry,
  };
}
