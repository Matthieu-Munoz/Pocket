// The local store wired to the phone (local-first Tasks MS1, MS2): its own
// SQLite database (`pocket-store.db`), the data key in SecureStore, the
// QuickCrypto provider, the relay through the API client, and the
// network and app-state triggers. Screens use the hooks in index.ts.
//
// The session token comes from the sign-in (mobile-auth): startup.ts
// registers its source with `setLocalSession`; until then the relay answers
// 401 and the sync waits (`expired`), local work going on.
import { createApiClient, newId } from "@pocket/shared";
import * as Application from "expo-application";
import * as Network from "expo-network";
import * as SecureStore from "expo-secure-store";
import { openDatabaseSync } from "expo-sqlite";
import { AppState } from "react-native";
import { cryptoProvider } from "@/crypto/provider";
import { bootClock, elapsedNow } from "../../../modules/pocket-clock";
import { API_URL } from "../api";
import { isOnline } from "../network";
import { deviceToday, setClockOffset } from "../today";
import { createLocalController, type LocalController } from "./controller";
import { createKeyStore } from "./key-store";
import { relayApiOf } from "./relay";
import { type ServerDate, timedFetch } from "./relay-fetch";
import { createSqliteAdapter } from "./sqlite-adapter";

/** The store's database, apart from the old cache's `pocket.db` (kept for the migration). */
export const STORE_DB_NAME = "pocket-store.db";
/** A relay call with no answer after this counts as a network failure (the rows go again). */
const REQUEST_TIMEOUT_MS = 30_000;

export type LocalSession = {
  getToken: () => string | null | Promise<string | null>;
  /** The relay answered 401: show _Reconnecte-toi pour synchroniser_. */
  onUnauthorized?: (code?: string) => void;
};

let session: LocalSession = { getToken: () => null };
/** The relay's last `Date` header and when it came (`elapsedNow`, the since-boot clock). */
let lastDate: ServerDate | null = null;

/** The sign-in's token source (mobile-auth); a new session lets the outbox go. */
export function setLocalSession(next: LocalSession): void {
  session = next;
  controller?.sync()?.sessionRestored();
}

// The timeout covers the body too; the Date's age is measured on the
// since-boot clock, so neither a phone clock changed meanwhile nor hours of
// deep sleep (`performance.now` stops there) can hide a skew.
const relayFetch = timedFetch({
  fetch: (url, init) =>
    fetch(url, {
      ...init,
      headers: {
        ...init.headers,
        "X-Pocket-Version":
          Application.nativeApplicationVersion && Application.nativeBuildVersion
            ? Application.nativeApplicationVersion +
              " (" +
              Application.nativeBuildVersion +
              ")"
            : "",
      },
    }),
  timeoutMs: REQUEST_TIMEOUT_MS,
  monoNow: elapsedNow,
  onDate: (date) => {
    lastDate = date;
  },
});

const api = createApiClient({
  baseUrl: API_URL,
  fetch: relayFetch,
  getToken: () => session.getToken(),
  getIdentity: () => controller?.identity() ?? null,
});

let beforeSync: () => Promise<unknown> = async () => {};

/** What each sync does first (keys/claim.ts), set at launch by startup.ts. */
export function setBeforeSync(next: () => Promise<unknown>): void {
  beforeSync = next;
}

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
    bootClock,
    today: (ms) => deviceToday(new Date(ms)),
    newId,
    perfNow: () => performance.now(),
    log: (line) => console.log(line),
    lastServerDate: () => lastDate,
    monoNow: elapsedNow,
    beforeSync: () => beforeSync(),
    onUnauthorized: (code) => session.onUnauthorized?.(code),
  });
  controller = created;
  // Screens' today follows the store's corrected clock (R4, C-3), as of now:
  // the meta's offset counts the anchor in, so a clock set by hand offline
  // moves no screen (G-5).
  setClockOffset(() => {
    const phase = created.getPhase();
    return phase.phase === "ready" ? phase.store.meta.clockOffsetMs : 0;
  });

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
