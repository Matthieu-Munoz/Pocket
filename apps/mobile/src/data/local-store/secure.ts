// SecureStore for everything kept beside the store (the words, a rotation,
// this phone's pair): one write at a time, in the order asked, and a read
// after the writes asked before it. A write still on its way when the
// sign-out clears its items lands before them, never after.
import * as SecureStore from "expo-secure-store";
import type { SecureStoreLike } from "./key-store";

export function inOrder(store: SecureStoreLike): SecureStoreLike {
  let turn: Promise<unknown> = Promise.resolve();
  const next = <T>(work: () => Promise<T>): Promise<T> => {
    const run = turn.then(work, work);
    turn = run.catch(() => {});
    return run;
  };
  return {
    getItemAsync: (key, options) =>
      turn.then(() => store.getItemAsync(key, options)),
    setItemAsync: (key, value, options) =>
      next(() => store.setItemAsync(key, value, options)),
    deleteItemAsync: (key, options) =>
      next(() => store.deleteItemAsync(key, options)),
  };
}

export const secureStore: SecureStoreLike = inOrder({
  getItemAsync: (key, options) => SecureStore.getItemAsync(key, options),
  setItemAsync: (key, value, options) =>
    SecureStore.setItemAsync(key, value, options),
  deleteItemAsync: (key, options) => SecureStore.deleteItemAsync(key, options),
});
