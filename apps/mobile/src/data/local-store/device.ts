// The local store wired to the phone (local-first Tasks MS1, MS2): its own
// SQLite database (`pocket-store.db`), the data key in SecureStore, the
// QuickCrypto provider, the relay through the API client, and the
// network and app-state triggers. Screens use the hooks in index.ts.
//
// The session token comes from the sign-in (mobile-auth): it registers its
// source with `setLocalSession`; until then the relay answers 401 and the
// sync waits (`expired`), local work going on.
import {
  createApiClient,
  type FetchLike,
  newId,
  type ResponseLike,
} from "@pocket/shared";
import * as Network from "expo-network";
import * as SecureStore from "expo-secure-store";
import { openDatabaseSync } from "expo-sqlite";
import { AppState } from "react-native";
import { cryptoProvider } from "@/crypto/provider";
import { API_URL } from "../api";
import { isOnline } from "../network";
import { deviceToday } from "../today";
import { createLocalController, type LocalController } from "./controller";
import { createKeyStore } from "./key-store";
import { relayApiOf } from "./relay";
import { createSqliteAdapter } from "./sqlite-adapter";

/** The store's database, apart from the old cache's `pocket.db` (kept for the migration). */
export const STORE_DB_NAME = "pocket-store.db";
/** A relay call with no answer after this counts as a network failure (the rows go again). */
const REQUEST_TIMEOUT_MS = 30_000;

export type LocalSession = {
  getToken: () => string | null | Promise<string | null>;
  /** The relay answered 401: show _Reconnecte-toi pour synchroniser_. */
  onUnauthorized?: () => void;
};

let session: LocalSession = { getToken: () => null };
/** The relay's last `Date` header and when it came (the device's clock). */
let lastDate: { date: string; receivedAtMs: number } | null = null;

/** The sign-in's token source (mobile-auth); a new session lets the outbox go. */
export function setLocalSession(next: LocalSession): void {
  session = next;
  controller?.sync()?.sessionRestored();
}

const relayFetch: FetchLike = async (url, init) => {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res: ResponseLike = await fetch(url, {
      ...init,
      signal: abort.signal,
    });
    const date = res.headers.get("date");
    if (date) lastDate = { date, receivedAtMs: Date.now() };
    return res;
  } finally {
    clearTimeout(timer);
  }
};

const api = createApiClient({
  baseUrl: API_URL,
  fetch: relayFetch,
  getToken: () => session.getToken(),
});

let controller: LocalController | null = null;

/** The phone's local store, created and wired on first use (not opened: `open()`). */
export function localController(): LocalController {
  if (controller) return controller;
  const created = createLocalController({
    // Opened and read synchronously at launch (no native round trips; the
    // store bench's `open=`/`reads=` A/B), written asynchronously after.
    adapter: async () => createSqliteAdapter(openDatabaseSync(STORE_DB_NAME)),
    keys: createKeyStore(SecureStore),
    provider: cryptoProvider(),
    relay: relayApiOf(api),
    wallMs: () => Date.now(),
    today: () => deviceToday(),
    newId,
    perfNow: () => performance.now(),
    log: (line) => console.log(line),
    lastServerDate: () => lastDate,
    onUnauthorized: () => session.onUnauthorized?.(),
  });
  controller = created;

  Network.getNetworkStateAsync().then(
    (state) => created.setOnline(isOnline(state)),
    () => {},
  );
  Network.addNetworkStateListener((state) =>
    created.setOnline(isOnline(state)),
  );
  AppState.addEventListener("change", (state) => {
    if (state === "active") created.onForeground();
    else if (state === "background") void created.onBackground();
  });
  return created;
}
