// What /connexion does around Google's button: post the ID token Google
// Identity Services hands the page (local-first plan, wave K: no code
// exchange, no client secret), and carry _Ta demande de suppression est
// annulée._ to the next screen.
import {
  ApiError,
  apiErrorBodySchema,
  apiRoutes,
  ERROR_MESSAGES,
  type FetchLike,
  type SignInResponse,
  signInResponseSchema,
} from "@pocket/shared";

/**
 * `POST auth/google/token` with `client: "web"`: the server answers with the
 * `pocket_session` cookie. Not through the typed client: the shared request
 * schema still reads `client: "mobile"` only (contract change requested by
 * the web-auth lane), and the client checks bodies before sending.
 */
export async function postGoogleToken(
  fetch: FetchLike,
  body: { idToken: string; nonce: string },
): Promise<SignInResponse> {
  let res: Awaited<ReturnType<FetchLike>>;
  try {
    res = await fetch(apiRoutes.authGoogleToken.path, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...body, client: "web" }),
    });
  } catch {
    throw new ApiError(0, "network", ERROR_MESSAGES.network);
  }
  let json: unknown;
  try {
    json = JSON.parse(await res.text());
  } catch {
    json = undefined;
  }
  if (!res.ok) {
    const retry = res.headers.get("retry-after");
    const extra =
      retry !== null && /^\d+$/.test(retry.trim())
        ? { retryAfterSeconds: Number(retry.trim()) }
        : {};
    const parsed = apiErrorBodySchema.safeParse(json);
    if (parsed.success) {
      const { code, message } = parsed.data.error;
      throw new ApiError(res.status, code, message, extra);
    }
    throw new ApiError(res.status, "server", ERROR_MESSAGES.server, extra);
  }
  const parsed = signInResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(res.status, "bad_response", ERROR_MESSAGES.bad_response);
  }
  return parsed.data;
}

/** A fresh nonce for Google's ID token (128 random bits, base64url). */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

type NoteStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Session storage key: the next screen shows the deletion-cancelled snackbar. */
export const DELETION_CANCELLED_KEY = "pocket.deletionCancelled";

/**
 * After a sign-in: notes the deletion-cancelled snackbar for the next screen
 * when this sign-in cancelled a deletion. Returns whether it did.
 */
export function finishSignIn(
  response: SignInResponse,
  storage: NoteStorage,
): boolean {
  if (!response.deletionCancelled) return false;
  try {
    storage.setItem(DELETION_CANCELLED_KEY, "1");
  } catch {
    return false;
  }
  return true;
}

/** Whether a sign-in just cancelled a deletion; read once. */
export function takeDeletionCancelled(storage: NoteStorage): boolean {
  try {
    if (storage.getItem(DELETION_CANCELLED_KEY) === null) return false;
    storage.removeItem(DELETION_CANCELLED_KEY);
    return true;
  } catch {
    return false;
  }
}

/** The card's inner width (400 − 2 × 32 px) when nothing was measured. */
const CARD_INNER = 336;

/** Google's button takes a width of 200 to 400 px: the card's, within that. */
export function googleButtonWidth(measured: number): number {
  if (measured <= 0) return CARD_INNER;
  return Math.min(400, Math.max(200, Math.floor(measured)));
}
