// A month's figures for Home and Plan (plan 2026-12-09, Decisions: the
// phone's figures). A month the cache can answer gives the engine's input
// from the phone's data, online or not; it never calls `monthSummary`. Any
// other (a past month before the cache) fetches the server's summary online,
// and is `offline` without a connection (_Disponible en ligne_).
import { ApiError, type MonthKey } from "@pocket/shared";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { dataStore } from "./device";
import { useLocalData } from "./local";
import {
  type MonthFigures,
  monthFiguresState,
  monthInputFor,
} from "./month-input";
import { deviceToday } from "./today";

export type { MonthFigures, MonthFiguresState } from "./month-input";

type Fetched = Parameters<typeof monthFiguresState>[0]["fetched"];

/**
 * `input` (run the engine on it with `deviceToday()`) for a cached month,
 * else the server's `summary`; `state` says which, or why neither.
 */
export function useMonthFigures(month: MonthKey): MonthFigures {
  const store = dataStore();
  const { data, loading } = useLocalData();
  const online = useSyncExternalStore(
    store.subscribe,
    store.isOnline,
    store.isOnline,
  );
  const today = deviceToday();
  const input = useMemo(
    () => (data ? monthInputFor(data, month, today) : null),
    [data, month, today],
  );
  const needsFetch = !loading && input === null;
  const [fetched, setFetched] = useState<{
    month: MonthKey;
    result: NonNullable<Fetched>;
  } | null>(null);
  const shown = fetched?.month === month ? fetched.result : null;
  const hasSummary = shown?.summary != null;

  useEffect(() => {
    if (!needsFetch || !online || hasSummary) return;
    let live = true;
    setFetched(null);
    store.monthSummary(month).then(
      (summary) => {
        if (live) setFetched({ month, result: { summary, error: null } });
      },
      (error: unknown) => {
        if (!live) return;
        const offline = error instanceof ApiError && error.code === "network";
        setFetched({
          month,
          result: { summary: null, error: offline ? "offline" : "error" },
        });
      },
    );
    return () => {
      live = false;
    };
  }, [store, month, needsFetch, online, hasSummary]);

  return monthFiguresState({ input, loading, online, fetched: shown });
}
