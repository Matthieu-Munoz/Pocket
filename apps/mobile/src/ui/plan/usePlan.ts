// The Plan tab's plan, from the local store (local-first plan, Task RMP1):
// readable and writable offline, moved at once by every write here or
// pulled from another device. Only the store's first open shows the
// skeleton. A store that couldn't open shows why, with _Réessayer_
// (patterns § Errors).
import type { IsoDate } from "@pocket/shared";
import { useCallback, useMemo } from "react";
import { deviceToday } from "@/data/today";
import { PLAN_COPY } from "./copy";
import { type PlanSource, planSourceFrom } from "./plan-data";
import { retryOpen, usePocketData } from "./pocket-store";

export type PlanState =
  | { status: "loading" }
  | { status: "error"; message: string; retrying: boolean }
  /** `today` is read when the plan renders (`deviceToday`), for the current month. */
  | { status: "ready"; source: PlanSource; today: IsoDate };

export function usePlan(): { state: PlanState; retry: () => void } {
  const today = deviceToday();
  const { data, failed } = usePocketData(today);
  const source = useMemo(() => (data ? planSourceFrom(data) : null), [data]);
  const retry = useCallback(() => retryOpen(), []);
  if (source) return { state: { status: "ready", source, today }, retry };
  if (failed)
    return {
      state: {
        status: "error",
        message: PLAN_COPY.storeFailed,
        retrying: false,
      },
      retry,
    };
  return { state: { status: "loading" }, retry };
}
