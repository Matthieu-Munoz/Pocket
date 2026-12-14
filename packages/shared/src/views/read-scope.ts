// One read, one derivation (Phase 7, F1): a bundle asks several helpers for
// the same derived figures (every closed month's late change above all), and
// each derived them again from the whole history. Inside `inReadScope` the
// first answer is kept for the rest of that synchronous read and dropped
// after it: a bundle is pure and runs to its end before any write, so the
// state can't change under it, and nothing outlives the call (the store's
// state is one object whose records change between reads).
import type { LocalState } from "../local/types";

const scopes = new WeakMap<LocalState, Map<string, unknown>>();

/** Runs `read` with a fresh memo for `state` (nested scopes share the outer one). */
export function inReadScope<T>(state: LocalState, read: () => T): T {
  if (scopes.has(state)) return read();
  scopes.set(state, new Map());
  try {
    return read();
  } finally {
    scopes.delete(state);
  }
}

/** `make()`, remembered under `key` for the current read scope of `state`; computed every time outside one. */
export function scoped<T>(state: LocalState, key: string, make: () => T): T {
  const memo = scopes.get(state);
  if (!memo) return make();
  if (memo.has(key)) return memo.get(key) as T;
  const value = make();
  memo.set(key, value);
  return value;
}
