// While a page stays shown: whether another device changed the Pocket's key,
// for a browser with nothing to send (no push tells it). One of the browser's
// shown tabs asks, five minutes apart at most, and tells the others; a page
// shown again reads it by itself (`SyncModeGate`).
import type { Id, MeResponse } from "@pocket/shared";
import type { LocalStoreHandle } from "@/local";

export const KEY_AGAIN_MS = 5 * 60_000;

/** The last `GET me` of the page, and a way to read it again (`useSyncMode`). */
type Mode = { me: MeResponse | null; recheck(): Promise<MeResponse> } | null;

const SILENT: ReadonlySet<string | undefined> = new Set([
  undefined,
  "offline",
  "off",
  "signedOut",
]);

/** Whether this browser holds the key of `epoch`, or a later one's. */
export const holdsKey = async (store: LocalStoreHandle, epoch: number) =>
  ((await store.heldKey())?.epoch ?? 0) >= epoch;

/** Returns the stop. Nothing is asked offline, signed out or with sync off. */
export function watchKey(
  pocketId: Id,
  store: () => Pick<LocalStoreHandle, "sync">,
  mode: () => Mode,
  page: Document = document,
): () => void {
  const name = `pocket-key-watch-${pocketId}`;
  const channel = new BroadcastChannel(name);
  const shown = () => page.visibilityState === "visible";
  const ask = async () => (await mode()?.recheck())?.pocket.keyEpoch;
  let askedAt = Date.now();
  let turn: AbortController | null = null;
  channel.onmessage = ({ data }) => {
    askedAt = Date.now();
    if (shown() && data !== mode()?.me?.pocket.keyEpoch) ask().catch(() => {});
  };

  /** This tab's turn: until it is hidden, or gone. */
  const asking = (signal: AbortSignal) =>
    new Promise<void>((done) => {
      if (signal.aborted) return done();
      let timer: ReturnType<typeof setTimeout>;
      const plan = () => {
        timer = setTimeout(
          async () => {
            askedAt = Date.now();
            if (
              navigator.onLine &&
              !SILENT.has(store().sync?.state) &&
              mode()?.me?.pocket.syncMode === "cloud"
            )
              await ask()
                .then((epoch) => channel.postMessage(epoch))
                .catch(() => {});
            if (!signal.aborted) plan();
          },
          Math.max(0, askedAt + KEY_AGAIN_MS - Date.now()),
        );
      };
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        done();
      });
      plan();
    });

  const look = () => {
    turn?.abort();
    turn = null;
    if (!shown()) return;
    askedAt = Date.now();
    turn = new AbortController();
    const { signal } = turn;
    const locks = navigator.locks;
    if (locks)
      locks.request(name, { signal }, () => asking(signal)).catch(() => {});
    else void asking(signal);
  };
  page.addEventListener("visibilitychange", look);
  look();
  return () => {
    page.removeEventListener("visibilitychange", look);
    turn?.abort();
    channel.close();
  };
}
