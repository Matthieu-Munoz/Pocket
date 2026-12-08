// The typed API client for the app. There is no login: calls carry no
// credentials.
import { type ApiClient, createApiClient } from "@pocket/shared";

// Set EXPO_PUBLIC_API_URL in apps/mobile/.env (see .env.example).
// The Android emulator reaches the host machine at 10.0.2.2.
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "https://pocket.matthieu-mnz.fr";

/** The client every screen uses. */
export const api: ApiClient = createApiClient({ baseUrl: API_URL });
