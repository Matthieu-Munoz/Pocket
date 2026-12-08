// Is the app online? The browser's navigator.onLine and online/offline
// events, and the API itself: when it has not answered for more than 10 s the
// web is offline too (pocket-components § Sync status; patterns § Web: online
// only). A tiny external store for useSyncExternalStore.

type OnlineWindow = EventTarget & { navigator: { onLine: boolean } };

/** How long the API may stay silent before the web shows itself offline. */
export const API_SILENCE_MS = 10_000;
/** While silent, how often a light request checks whether it answers again. */
export const PING_EVERY_MS = 5_000;

/** How a request to the API ended: any HTTP answer, or none (network error, gateway down). */
export type ApiOutcome = "answered" | "unanswered";

export type ApiHealth = {
  /** A request goes out; call the returned function with how it ended. */
  track(): (outcome: ApiOutcome) => void;
  silent(): boolean;
  subscribe(listener: () => void): () => void;
};

/**
 * Follows the API's answers. Silence starts with the oldest request still
 * waiting (or failed) since the last answer; after API_SILENCE_MS it turns
 * the store offline, and `ping` (when given) is tried every PING_EVERY_MS
 * until the API answers again. Any answer, an error status included, ends it.
 */
export function createApiHealth(
  opts: { ping?: () => Promise<boolean> } = {},
): ApiHealth {
  const listeners = new Set<() => void>();
  const pending = new Set<number>();
  let nextToken = 1;
  let since: number | null = null;
  let isSilent = false;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setTimeout> | null = null;

  const emit = () => {
    for (const listener of listeners) listener();
  };

  const schedulePing = () => {
    if (!opts.ping || pingTimer !== null) return;
    pingTimer = setTimeout(async () => {
      const answered = await opts.ping?.().catch(() => false);
      pingTimer = null;
      if (answered) answer();
      else if (isSilent) schedulePing();
    }, PING_EVERY_MS);
  };

  const watch = () => {
    if (since === null || silenceTimer !== null || isSilent) return;
    silenceTimer = setTimeout(
      () => {
        silenceTimer = null;
        if (since === null) return;
        if (Date.now() - since < API_SILENCE_MS) return watch();
        isSilent = true;
        emit();
        schedulePing();
      },
      Math.max(0, since + API_SILENCE_MS - Date.now()),
    );
  };

  const answer = () => {
    if (silenceTimer !== null) clearTimeout(silenceTimer);
    if (pingTimer !== null) clearTimeout(pingTimer);
    silenceTimer = null;
    pingTimer = null;
    // The API answers: requests still in flight no longer count as silence.
    pending.clear();
    since = null;
    const was = isSilent;
    isSilent = false;
    if (was) emit();
    watch();
  };

  return {
    track() {
      const token = nextToken++;
      pending.add(token);
      if (since === null) since = Date.now();
      watch();
      let settled = false;
      return (outcome) => {
        if (settled) return;
        settled = true;
        pending.delete(token);
        if (outcome === "answered") answer();
      };
    },
    silent: () => isSilent,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type OnlineStore = {
  subscribe(listener: () => void): () => void;
  getSnapshot(): boolean;
  getServerSnapshot(): boolean;
};

export function createOnlineStore(
  win: OnlineWindow | undefined,
  health?: ApiHealth,
): OnlineStore {
  return {
    subscribe(listener) {
      const offHealth = health?.subscribe(listener);
      if (!win) return () => offHealth?.();
      win.addEventListener("online", listener);
      win.addEventListener("offline", listener);
      return () => {
        offHealth?.();
        win.removeEventListener("online", listener);
        win.removeEventListener("offline", listener);
      };
    },
    getSnapshot: () =>
      (win ? win.navigator.onLine : true) && !(health?.silent() ?? false),
    getServerSnapshot: () => true,
  };
}
