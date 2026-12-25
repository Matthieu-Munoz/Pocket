// The sign-in screen's words (09-content § Sign-in) and which note a failed
// sign-in shows (screens/sign-in.md § States). One slot, a neutral note.
import { ApiError, ERROR_MESSAGES, rateLimitedMessage } from "@pocket/shared";

export const SIGN_IN_COPY = {
  title: "Connexion",
  tagline: "Ton budget personnel",
  google: "Continuer avec Google",
  privacy: "Confidentialité",
  cancelled: "Connexion annulée.",
  googleDown: "Google ne répond pas. Réessaie dans un instant.",
  closed: ERROR_MESSAGES.not_allowed,
  accountClosed: ERROR_MESSAGES.account_closed,
  full: ERROR_MESSAGES.full,
  /** _Session expired, sync on_: the web always syncs. */
  expired: ERROR_MESSAGES.unauthorized,
  /** A sign-out or a deletion that left something here (proposed, security round). */
  wipeFailed:
    "Ton budget n’a pas pu être entièrement effacé de ce navigateur. Reconnecte-toi, puis déconnecte-toi à nouveau.",
  /** A sign-out no page saw end, all of it still here (proposed, security round). */
  wipeKept:
    "Ton budget est resté sur ce navigateur. Reconnecte-toi, puis déconnecte-toi à nouveau pour l’effacer.",
  /** The snackbar on the next screen after a sign-in that cancelled a deletion. */
  deletionCancelled: "Ta demande de suppression est annulée.",
} as const;

/** The per-IP window (accounts plan, Task A4): 20 tries per 15 minutes. */
const SIGN_IN_WINDOW_SECONDS = 15 * 60;

/** The note for a sign-in that didn't go through. */
export function signInNote(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "not_allowed") return SIGN_IN_COPY.closed;
    if (error.code === "account_closed") return SIGN_IN_COPY.accountClosed;
    if (error.code === "full") return SIGN_IN_COPY.full;
    if (error.status === 429) {
      return rateLimitedMessage(
        error.retryAfterSeconds ?? SIGN_IN_WINDOW_SECONDS,
      );
    }
    // Google's token refused (expired, another audience): nothing signed in.
    if (error.status === 401) return SIGN_IN_COPY.cancelled;
  }
  return SIGN_IN_COPY.googleDown;
}
