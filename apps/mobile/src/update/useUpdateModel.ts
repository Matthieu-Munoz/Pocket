// The updater's state for a screen (the version row, the launch dialog).
import { useSyncExternalStore } from "react";
import { updater } from "./device";
import type { UpdateModel } from "./model";

export function useUpdateModel(): UpdateModel {
  const u = updater();
  return useSyncExternalStore(u.subscribe, u.get, u.get);
}
