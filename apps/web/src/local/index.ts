// Stub for lane web-store (local-first, wave LB): the browser's local store.
// Throws until web-store lands, so nothing reads the store by accident.

/** The open local store of this tab (web-store fills it). */
export function useStore(): never {
  throw new Error("not implemented: web-store (local-first, wave LB)");
}
