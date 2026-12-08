// Is the browser online? A tiny external store over navigator.onLine and the
// window's online/offline events, for useSyncExternalStore.

type OnlineWindow = EventTarget & { navigator: { onLine: boolean } };

export type OnlineStore = {
  subscribe(listener: () => void): () => void;
  getSnapshot(): boolean;
  getServerSnapshot(): boolean;
};

export function createOnlineStore(win: OnlineWindow | undefined): OnlineStore {
  return {
    subscribe(listener) {
      if (!win) return () => {};
      win.addEventListener("online", listener);
      win.addEventListener("offline", listener);
      return () => {
        win.removeEventListener("online", listener);
        win.removeEventListener("offline", listener);
      };
    },
    getSnapshot: () => (win ? win.navigator.onLine : true),
    getServerSnapshot: () => true,
  };
}
