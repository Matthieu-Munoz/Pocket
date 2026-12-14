"use client";
// The months' pages on the browser's store (local-first plan, Task WM1):
// today for the bundles, writes as commands, and the automatic entries
// logged as the store opens and after every sync (design §5.3: the store
// runs `automatic.materialize` at launch and after each pull, as the server
// logged them before each read).
import type {
  CommandInput,
  CommandType,
  IsoDate,
  LocalState,
  ResultOf,
} from "@pocket/shared";
import {
  createContext,
  type DependencyList,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useBundle, useStore } from "@/local";
import { useOnline } from "@/ui/pocket/use-online";
import { catchUp, closeGate, isSettled, resultOf } from "./local-run";

const TodayContext = createContext<IsoDate | null>(null);
/** Whether the store held the budget as it opened; null until it is open. */
const OpenedContext = createContext<boolean | null>(null);

export function MonthsStore({
  today,
  children,
}: {
  today: IsoDate;
  children: ReactNode;
}) {
  const store = useStore();
  const ready = store.phase === "ready";
  const syncedAt = store.sync?.lastSyncedAt ?? null;
  // Read once, as the store opens: a budget filling in page by page during
  // a fresh browser's first pull is not one to show yet.
  const [opened, setOpened] = useState<boolean | null>(null);
  if (ready && opened === null && store.state) {
    setOpened(store.state.all("settings").length > 0);
  }
  // Every run asks for a sync, and a sync moves `syncedAt`: a pass runs only
  // when the records or the day changed since the last one, or the loop
  // would never stop.
  const latest = useRef(store);
  useEffect(() => {
    latest.current = store;
  });
  const materialized = useRef<{ version: number; today: IsoDate } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs as the store opens, after each sync and on a new day; `store.run` changes with every snapshot
  useEffect(() => {
    if (!ready) return;
    const last = materialized.current;
    if (last && last.version === latest.current.version && last.today === today)
      return;
    latest.current
      .run({ type: "automatic.materialize" })
      .then(() => {
        materialized.current = { version: latest.current.version, today };
      })
      .catch(() => undefined);
  }, [ready, syncedAt, today]);
  return (
    <TodayContext value={today}>
      <OpenedContext value={opened}>{children}</OpenedContext>
      {/* The store's state for the E2E suite (a spec waits for its writes
          to reach the relay before the next test's browser pulls them). */}
      <span
        hidden
        data-local-store={store.phase}
        data-local-sync={store.sync?.state ?? ""}
        data-local-synced-at={syncedAt ?? ""}
      />
    </TodayContext>
  );
}

/** Today in Paris (or the E2E suite's pinned day), as the server read it. */
export function useToday(): IsoDate {
  const today = useContext(TodayContext);
  if (!today) throw new Error("useToday: render inside MonthsStore");
  return today;
}

/**
 * `useBundle` for the months' screens: null (their loading state) until the
 * store opened holding the budget or its first sync is over (`isSettled`).
 */
export function useMonthsBundle<T>(
  bundle: (state: LocalState) => T,
  deps: DependencyList = [],
): T | null {
  const { sync } = useStore();
  const data = useBundle(bundle, deps);
  const opened = useContext(OpenedContext);
  return opened !== null && isSettled(opened, sync) ? data : null;
}

/** Runs a command; resolves with its result, rejects with `CommandRefused` or the store's error. */
export function useRun(): <T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
) => Promise<ResultOf<T>> {
  const { run } = useStore();
  return async (command) => resultOf(await run(command));
}

/**
 * Closing and reopening with Cloud Sync on need the device caught up
 * (design §7.3): `offline` disables them (_Disponible en ligne_);
 * `ensure()` syncs first when needed (`catching`: _Envoi de tes
 * modifications avant la clôture…_) and says whether the write may go.
 */
export function useCaughtUp(): {
  /** Cloud Sync is on: the write waits for the connection (a menu item's `writes`). */
  needsOnline: boolean;
  offline: boolean;
  catching: boolean;
  ensure: () => Promise<boolean>;
} {
  const store = useStore();
  const online = useOnline();
  const latest = useRef(store);
  useEffect(() => {
    latest.current = store;
  });
  const [catching, setCatching] = useState(false);
  const ensure = async () => {
    const gate = closeGate(latest.current.sync, online, Date.now());
    if (gate !== "catchUp") return gate === "ready";
    setCatching(true);
    try {
      return await catchUp({
        read: () => latest.current.sync,
        syncNow: () => latest.current.syncNow(),
      });
    } finally {
      setCatching(false);
    }
  };
  const needsOnline = store.sync?.state !== "off";
  return {
    needsOnline,
    offline: needsOnline && !online,
    catching,
    ensure,
  };
}
