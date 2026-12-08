// The typed API client for the app: Bearer token from secure storage, and any
// 401 ends the session (the login screen then covers everything).
import { type ApiClient, ApiError, createApiClient } from "@pocket/shared";
import { useEffect } from "react";
import { AppState } from "react-native";
import { API_URL, getToken, onUnauthorized } from "./auth";

export { API_URL };

/** Calls `onUnauthorized` when a call answers 401, then rethrows. */
export function withUnauthorizedHandler(
  client: ApiClient,
  handler: () => void,
): ApiClient {
  const wrapped: Record<string, (args?: unknown) => Promise<unknown>> = {};
  for (const [name, fn] of Object.entries(client) as [
    string,
    (args?: unknown) => Promise<unknown>,
  ][]) {
    wrapped[name] = async (args) => {
      try {
        return await fn(args);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) handler();
        throw error;
      }
    };
  }
  return wrapped as unknown as ApiClient;
}

/**
 * The client every screen uses. Not for logging in: a wrong password is a 401
 * too, and must not end a session (`signIn` has its own client).
 */
export const api: ApiClient = withUnauthorizedHandler(
  createApiClient({ baseUrl: API_URL, getToken }),
  onUnauthorized,
);

/**
 * Checks the stored session when the app starts and each time it comes back to
 * the foreground, so a revoked or expired token shows the login screen even on
 * a screen that hasn't called the API yet. Offline, nothing happens.
 */
export function useSessionCheck(signedIn: boolean): void {
  useEffect(() => {
    if (!signedIn) return;
    const check = () => void api.authSession().catch(() => {});
    check();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => sub.remove();
  }, [signedIn]);
}
