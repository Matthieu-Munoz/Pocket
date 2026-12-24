"use client";

import { useCallback, useEffect, useRef } from "react";
import { useOptionalStoreActions, useOptionalStoreSelect } from "@/local/react";

/** No answer to a retry: the tab that syncs is gone, or asleep. */
const ANSWER_MS = 20_000;

/**
 * _Réessayer_: asks for a sync, and says whether it went through. The store
 * answers by its state alone (another tab may be the one that syncs): a
 * sync's start, then its end.
 */
export function useSyncRetry(): () => Promise<boolean> {
  const actions = useOptionalStoreActions();
  const state = useOptionalStoreSelect((s) => s?.sync?.state ?? null);
  const waiting = useRef<{ started: boolean; end: (ok: boolean) => void }[]>(
    [],
  );
  const now = useRef(state);
  useEffect(() => {
    now.current = state;
    if (state === "syncing") {
      for (const wait of waiting.current) wait.started = true;
      return;
    }
    const ended = waiting.current.filter((wait) => wait.started);
    waiting.current = waiting.current.filter((wait) => !wait.started);
    for (const wait of ended) wait.end(state === "idle");
  }, [state]);
  useEffect(
    () => () => {
      for (const wait of waiting.current) wait.end(false);
      waiting.current = [];
    },
    [],
  );
  return useCallback(
    () =>
      new Promise<boolean>((resolve) => {
        if (!actions) {
          resolve(false);
          return;
        }
        const timer = setTimeout(() => wait.end(false), ANSWER_MS);
        const wait = {
          // One already runs: its end answers.
          started: now.current === "syncing",
          end: (ok: boolean) => {
            clearTimeout(timer);
            waiting.current = waiting.current.filter((w) => w !== wait);
            resolve(ok);
          },
        };
        waiting.current.push(wait);
        actions.syncNow();
      }),
    [actions],
  );
}
