// What /connexion does around Google's button: post the ID token Google
// Identity Services hands the page (local-first plan, wave K: no code
// exchange, no client secret), and carry _Ta demande de suppression est
// annulée._ to the next screen.
import {
  createApiClient,
  type FetchLike,
  type SignInResponse,
} from "@pocket/shared";

/**
 * `POST auth/google/token` with `client: "web"`, through the typed client:
 * the server answers with the `pocket_session` cookie and no token.
 */
export async function postGoogleToken(
  fetch: FetchLike,
  body: { idToken: string; nonce: string },
): Promise<SignInResponse> {
  const api = createApiClient({ baseUrl: "", fetch });
  return api.authGoogleToken({ body: { ...body, client: "web" } });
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
