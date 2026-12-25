// The typed API client for Client Components, and the message to show for its errors.
import {
  ApiError,
  createApiClient,
  ERROR_MESSAGES,
  type FetchLike,
  type Id,
} from "@pocket/shared";
import { signInHref } from "@/app/connexion/next-path";
import { openIdentity, watchIdentity } from "@/local/identity";
import {
  LeaderLostError,
  LeaderSilentError,
  NoLeaderError,
  NotPulledError,
} from "@/local/tabs";
import { budgetUsed, wiping } from "@/local/wipe-mark";
import { placeOnScreen } from "@/ui/pocket/entry";
import type { ApiOutcome } from "@/ui/pocket/online";
import { rememberPlace } from "@/ui/pocket/return-place";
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

/** The sign-in routes answer 401 for their own reasons: their screens say why. */
const SIGN_IN_ROUTES = "/api/auth/";

let redirectHolds = 0;

/**
 * Holds the redirect `signInOnExpiry` makes on a 401, while this page ends
 * the session on purpose (signing out, deleting the account): a sync started
 * meanwhile gets a 401 that mustn't take the page away mid-flow. Returns the
 * release (idempotent); the flows that end on /connexion never release it.
 */
export function holdSignInRedirect(): () => void {
  redirectHolds++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    redirectHolds--;
  };
}

/** Where a removed browser goes (pairing.md: _Ce navigateur a été retiré de ton Pocket._). */
export const REVOKED_HREF = "/unlock?etat=retire";

/**
 * Wraps fetch so a 401 (the session expired, was signed out elsewhere or the
 * account deleted) sends the browser to /connexion, marked expired, and back
 * to this page once signed in (sign-in.md § Entry points). The browser's
 * store keeps every write meanwhile; they are sent after the sign-in. A 401
 * `device_revoked` (this browser was removed from the Pocket) goes to the
 * revoked page instead. Not while a sign-out or a deletion holds it
 * (`holdSignInRedirect`).
 */
export function signInOnExpiry(
  inner: FetchLike,
  {
    go = (href: string) => window.location.assign(href),
    here = () => window.location,
    held = () => redirectHolds > 0,
    leave = () => rememberPlace(placeOnScreen),
  }: {
    go?: (href: string) => void;
    here?: () => { pathname: string; search: string };
    held?: () => boolean;
    leave?: () => void;
  } = {},
): FetchLike {
  return async (url, init) => {
    const res = await inner(url, init);
    if (res.status !== 401 || url.startsWith(SIGN_IN_ROUTES) || held()) {
      return res;
    }
    // The body read once here, and handed on as it came.
    const text = await res.text();
    const out = {
      status: res.status,
      ok: res.ok,
      headers: res.headers,
      text: async () => text,
    };
    const { pathname, search } = here();
    if (errorCodeOf(text) === "device_revoked") {
      if (pathname !== "/unlock") go(REVOKED_HREF);
    } else {
      // What was open on it waits in this tab (`placeAfterSignIn`).
      leave();
      go(signInHref(`${pathname}${search}`, { expired: true }));
    }
    return out;
  };
}

function errorCodeOf(text: string): string | null {
  try {
    const code = (JSON.parse(text) as { error?: { code?: unknown } })?.error
      ?.code;
    return typeof code === "string" ? code : null;
  } catch {
    return null;
  }
}

/** Wraps fetch so a call the open store's session answered, sent since a sign-out was asked for, says its budget is in use (`budgetUsed`). */
export function notesUse(
  inner: FetchLike,
  used: (pocketId: Id) => unknown = budgetUsed,
  asked: () => unknown = () => wiping()?.asked,
): FetchLike {
  return async (url, init) => {
    const is = asked() ? openIdentity() : null;
    const res = await inner(url, init);
    if (is && res.ok && !url.startsWith(SIGN_IN_ROUTES)) void used(is.pocketId);
    return res;
  };
}

/** The browser's fetch as every API call makes it: tracked, the sign-in on a 401, the open store closed once the session is another's. */
export const pageFetch = (): FetchLike =>
  notesUse(
    watchIdentity(
      signInOnExpiry(
        trackedFetch((url, init) =>
          (globalThis as unknown as { fetch: FetchLike }).fetch(url, init),
        ),
      ),
    ),
  );

export const api = createApiClient({
  baseUrl: "",
  fetch: pageFetch(),
  getIdentity: openIdentity,
});

/** The French message to show for a failed call, or a write the store refused. */
export function apiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof LeaderSilentError) return OTHER_TAB;
  if (
    error instanceof NoLeaderError ||
    error instanceof LeaderLostError ||
    error instanceof NotPulledError
  ) {
    return LOCAL_WRITE_FAILED;
  }
  return ERROR_MESSAGES.network;
}

/** The tab that holds this browser's store can't answer (`LeaderSilentError`). */
export const OTHER_TAB =
  "Un autre onglet de Pocket ne répond pas. Ferme-le, puis réessaie.";

/**
 * A write the browser's store didn't take (no leader tab, the store not
 * ready or not pulled yet, the leader gone mid-write): it never went to the
 * server, so not _Pocket ne répond pas_ (09-content § Errors, the web's
 * line beside the phone's _Le téléphone n’a pas pu l’enregistrer._).
 */
export const LOCAL_WRITE_FAILED =
  "Ce navigateur n’a pas pu l’enregistrer. Réessaie.";
