// Phase 0 stub bodies. Internal: not exported from the engine index.
import { NotImplementedError } from "./types";

/** Throws NotImplementedError for `fn`; takes the stub's arguments so none reads as unused. */
export function notImplemented(fn: string, ..._args: unknown[]): never {
  throw new NotImplementedError(fn);
}
