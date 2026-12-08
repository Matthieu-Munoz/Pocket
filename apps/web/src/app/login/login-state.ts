// What the login form shows after a failed attempt (screens/login.md § States).
import { ApiError, ERROR_MESSAGES } from "@pocket/shared";

export const EMPTY_PASSWORD = "Indique ton mot de passe";

export type LoginFailure =
  /** Under the field; `selectField` so retyping replaces the value. */
  | { fieldError: string; selectField: true }
  /** Too many attempts: under the field, button disabled until `lockedUntil` (ms). */
  | { fieldError: string; lockedUntil: number }
  /** Server unreachable: under the button, which reads _Réessayer_. */
  | { formError: string; retry: true };

/** _Indique ton mot de passe_ for an empty field, else null. */
export function validatePassword(password: string): string | null {
  return password.length === 0 ? EMPTY_PASSWORD : null;
}

export function loginFailure(error: unknown, now: number): LoginFailure {
  if (error instanceof ApiError) {
    if (error.code === "bad_password" || error.status === 401) {
      return { fieldError: ERROR_MESSAGES.bad_password, selectField: true };
    }
    if (error.status === 429) {
      return {
        fieldError: error.message,
        lockedUntil: now + (error.retryAfterSeconds ?? 300) * 1000,
      };
    }
  }
  return { formError: ERROR_MESSAGES.network, retry: true };
}
