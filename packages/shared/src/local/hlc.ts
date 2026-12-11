// The hybrid logical clock (design §7.1; `Hlc` in types.ts). Stub until the
// store-core lane's Task S1.
import type { Id } from "../domain/primitives";
import type { Hlc } from "./types";

/** The next clock for a write: never below `last`, even when the wall clock goes back; the counter rolls the millis over. */
export function hlcNow(_last: Hlc, _wallMs: number, _deviceId: Id): Hlc {
  throw new Error("not implemented");
}

/** `last` after receiving `remote`: absorbs a later remote clock. */
export function hlcReceive(_last: Hlc, _remote: Hlc, _wallMs: number): Hlc {
  throw new Error("not implemented");
}

/** `0000000000000-0000-<deviceId>`, below every real clock. */
export function hlcZero(_deviceId: Id): Hlc {
  throw new Error("not implemented");
}

/** < 0, 0, > 0; equal millis and counters go to the higher device id. */
export function compareHlc(_a: Hlc, _b: Hlc): number {
  throw new Error("not implemented");
}
