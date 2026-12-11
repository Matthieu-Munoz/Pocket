// Réglages' data from the local state. Stub until Task P3.
import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-settings.ts` returns today; Task P3 pins it. */
export type SettingsBundle = unknown;

export function settingsBundle(
  _state: LocalState,
  _args: { today: IsoDate },
): SettingsBundle {
  throw new Error("not implemented");
}
