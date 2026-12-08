// The Plan tab's plan, from the phone's cache (`useLocalData`): readable
// offline, and refreshed in the background with the rest of the cache. Only
// the first launch, with no cache yet, shows the skeleton. When that first
// load fails, _Réessayer_ keeps the error on screen with its button loading;
// a second failure shows the same message (patterns § Errors).
import {
  ERROR_MESSAGES,
  type IsoDate,
  POCKET_TIME_ZONE,
  todayIn,
} from "@pocket/shared";
import { useCallback, useMemo, useState } from "react";
import { useLocalData } from "@/data/local";
import { refresh } from "@/data/sync";
import { type PlanSource, planSourceFrom } from "./plan-data";

export type PlanState =
  | { status: "loading" }
  | { status: "error"; message: string; retrying: boolean }
  /** `today` is read when the plan renders (Europe/Paris), for the current month. */
  | { status: "ready"; source: PlanSource; today: IsoDate };

export function usePlan(): { state: PlanState; retry: () => void } {
  const { data, loading, error } = useLocalData();
  const [retrying, setRetrying] = useState(false);
  const source = useMemo(() => (data ? planSourceFrom(data) : null), [data]);
  const retry = useCallback(() => {
    setRetrying(true);
    // A failure comes back through `useLocalData().error`.
    refresh()
      .catch(() => {})
      .finally(() => setRetrying(false));
  }, []);
  if (source)
    return {
      state: {
        status: "ready",
        source,
        today: todayIn(POCKET_TIME_ZONE, new Date()),
      },
      retry,
    };
  if (loading && !retrying) return { state: { status: "loading" }, retry };
  return {
    state: {
      status: "error",
      message: error?.message ?? ERROR_MESSAGES.network,
      retrying,
    },
    retry,
  };
}
