// The session on Android: a long-lived token in secure storage
// (patterns.md § Authentication, screens/login.md). A 401 from any call clears
// it and flags the session as expired, so the login screen says why it's back.
import {
  type ApiClient,
  ApiError,
  createApiClient,
  ERROR_MESSAGES,
  loginRequestSchema,
} from "@pocket/shared";
import * as SecureStore from "expo-secure-store";
import { useEffect, useSyncExternalStore } from "react";

// Set EXPO_PUBLIC_API_URL in apps/mobile/.env (see .env.example).
// The Android emulator reaches the host machine at 10.0.2.2.
// Re-exported by `./api`, which every screen imports instead of this file.
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "https://pocket.matthieu-mnz.fr";

/** A client with no session handling: login, and logout with a token being dropped. */
function sessionlessApi(token?: string): ApiClient {
  return createApiClient({
    baseUrl: API_URL,
    getToken: token ? () => token : undefined,
  });
}

const TOKEN_KEY = "pocket.session-token";

export type SessionStatus = "loading" | "signedOut" | "signedIn";
export type Session = { status: SessionStatus; expired: boolean };

let session: Session = { status: "loading", expired: false };
/** The stored token once read; `undefined` until then. */
let token: string | null | undefined;
let restoring: Promise<void> | null = null;
const listeners = new Set<(session: Session) => void>();

function setSession(next: Session) {
  if (next.status === session.status && next.expired === session.expired)
    return;
  session = next;
  for (const listener of listeners) listener(session);
}

export function getSession(): Session {
  return session;
}

export function subscribeSession(
  listener: (session: Session) => void,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function getToken(): Promise<string | null> {
  if (token === undefined) token = await SecureStore.getItemAsync(TOKEN_KEY);
  return token;
}

/** Reads the stored token once at startup: signed in if there is one. */
export function restoreSession(): Promise<void> {
  restoring ??= getToken().then(
    (stored) => {
      if (session.status === "loading")
        setSession({
          status: stored ? "signedIn" : "signedOut",
          expired: false,
        });
    },
    () => {
      token = null;
      setSession({ status: "signedOut", expired: false });
    },
  );
  return restoring;
}

/**
 * Logs in as the mobile client and keeps the token. Throws the `ApiError`
 * the login screen shows: `invalid` (empty field), `bad_password`,
 * `rate_limited`, `network`…
 */
export async function signIn(password: string): Promise<void> {
  const body = { password, client: "mobile" as const };
  const checked = loginRequestSchema.safeParse(body);
  if (!checked.success)
    throw new ApiError(
      0,
      "invalid",
      checked.error.issues[0]?.message ?? ERROR_MESSAGES.bad_password,
    );

  const result = await sessionlessApi().authLogin({ body });
  if (!result.token)
    throw new ApiError(200, "bad_response", ERROR_MESSAGES.bad_response);

  await SecureStore.setItemAsync(TOKEN_KEY, result.token);
  token = result.token;
  setSession({ status: "signedIn", expired: false });
}

async function forgetToken() {
  token = null;
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // Nothing to delete, or the keystore is gone: either way there is no token.
  }
}

/** _Se déconnecter_: revokes the session on the server when it can, and forgets it here. */
export async function signOut(): Promise<void> {
  const current = await getToken();
  await forgetToken();
  setSession({ status: "signedOut", expired: false });
  if (current)
    await sessionlessApi(current)
      .authLogout()
      .catch(() => {});
}

/** Called by the API client on any 401: the session is over. */
export function onUnauthorized(): void {
  if (session.status !== "signedIn") return;
  token = null;
  setSession({ status: "signedOut", expired: true });
  void forgetToken();
}

/** The session for React: starts reading the stored token on first use. */
export function useSession(): Session {
  useEffect(() => {
    void restoreSession();
  }, []);
  return useSyncExternalStore(subscribeSession, getSession, getSession);
}
