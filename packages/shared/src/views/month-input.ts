// The engine's input for a month, from the local state (moved from the
// phone's `data/month-input.ts`). Stub until Task P3.
import type { MonthKey } from "../domain/primitives";
import type { MonthInput } from "../engine/types";
import type { LocalState } from "../local/types";

export function monthInputFor(
  _state: LocalState,
  _month: MonthKey,
): MonthInput {
  throw new Error("not implemented");
}
