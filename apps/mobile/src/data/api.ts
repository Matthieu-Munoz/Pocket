// The typed API client for the app. There is no login: calls carry no
// credentials.
import {
  type ApiClient,
  createApiClient,
  type FetchLike,
} from "@pocket/shared";
import { timedFetch } from "./local-store/relay-fetch";

// Set EXPO_PUBLIC_API_URL in apps/mobile/.env (see .env.example).
// The Android emulator reaches the host machine at 10.0.2.2.
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "https://pocket.matthieu-mnz.fr";

/**
 * A call with no answer after this fails as a network error (status 0,
 * `network`): React Native's fetch has no timeout of its own, so a network
 * that takes the request and drops it would spin for good.
 */
const API_TIMEOUT_MS = 30_000;

/** The global fetch with the 30 s limit, the body's read included. */
export const apiFetch: FetchLike = timedFetch({
  fetch: (url, init) => fetch(url, init),
  timeoutMs: API_TIMEOUT_MS,
  monoNow: () => performance.now(),
  onDate: () => {},
});

/** The client every screen uses. */
export const api: ApiClient = createApiClient({
  baseUrl: API_URL,
  fetch: apiFetch,
});
