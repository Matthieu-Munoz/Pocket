// Values kept while the app runs (a cold start, a new JS context, clears
// them): module stores that every mounted screen subscribes to, so a change
// made on one screen reaches the others.
import { useSyncExternalStore } from "react";

export type SessionStore<T> = {
  get: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
};

export function sessionStore<T>(initial: T): SessionStore<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (Object.is(next, value)) return;
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** A session value as React state; the setter is stable. */
export function useSessionStore<T>(
  store: SessionStore<T>,
): [T, (value: T) => void] {
  return [useSyncExternalStore(store.subscribe, store.get), store.set];
}

export type SessionSet<T> = {
  get: () => ReadonlySet<T>;
  add: (item: T) => void;
  remove: (item: T) => void;
  clear: () => void;
  subscribe: (listener: () => void) => () => void;
};

/** A set kept for the session; each change is a new set (React state). */
export function sessionSet<T>(): SessionSet<T> {
  const store = sessionStore<ReadonlySet<T>>(new Set());
  return {
    get: store.get,
    subscribe: store.subscribe,
    add: (item) => {
      if (store.get().has(item)) return;
      store.set(new Set(store.get()).add(item));
    },
    clear: () => {
      if (store.get().size > 0) store.set(new Set());
    },
    remove: (item) => {
      if (!store.get().has(item)) return;
      const next = new Set(store.get());
      next.delete(item);
      store.set(next);
    },
  };
}

export function useSessionSet<T>(set: SessionSet<T>): ReadonlySet<T> {
  return useSyncExternalStore(set.subscribe, set.get);
}
