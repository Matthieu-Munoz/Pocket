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
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLatestStore } from "@/lib/latest-store";
import {
  firstPullDone,
  useBundle,
  useStoreActions,
  useStoreSelect,
} from "@/local";
import { useRecordRevision, useToday as useStoreToday } from "@/local/react";
import { ownChange } from "@/ui/pocket/own-change";
import { useOnline } from "@/ui/pocket/use-online";
import {
  catchUp,
  closeGate,
  type Materialized,
  materializeDue,
  resultOf,
} from "./local-run";

const TodayContext = createContext<IsoDate | null>(null);

/**
 * Around a months' segment (close, check-in, À venir, Réglages, reports),
 * inside the app's one store (the (app) layout's keys gate opens it): today
 * for the bundles, and the automatic entries logged as the store opens and
 * after every sync that changed the records.
 */
export function MonthsStore({ children }: { children: ReactNode }) {
  // One value each: a sync's status (_envoi…_, a progress) renders the
  // months' screens nothing again (Phase 7, Y3).
  const { run } = useStoreActions();
  const today = useStoreToday();
  const ready = useStoreSelect((s) => s.phase === "ready");
  const syncedAt = useStoreSelect((s) => s.sync?.lastSyncedAt ?? null);
  const version = useStoreSelect((s) => s.version);
  // Every run asks for a sync, and a sync moves `syncedAt`: a pass runs only
  // when the records or the day changed since the last one, or the loop
  // would never stop (`materializeDue`).
  const latest = useRef(version);
  useEffect(() => {
    latest.current = version;
  });
  const materialized = useRef<Materialized | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs as the store opens, after each sync and on a new day
  useEffect(() => {
    if (!ready) return;
    if (!materializeDue(materialized.current, latest.current, today)) return;
    run({ type: "automatic.materialize" })
      // Then the icon move (D16.36): nothing to write once it has run.
      .then(() => run({ type: "icons.move" }))
      .then(() => {
        materialized.current = { version: latest.current, today };
      })
      .catch(() => undefined);
  }, [ready, syncedAt, today]);
  return <TodayContext value={today}>{children}</TodayContext>;
}

/**
 * The layout of every months' segment (close, check-in, À venir, Réglages,
 * reports; WS-17): each segment's `layout.tsx` re-exports it. The pages
 * show their own loading state until the store has pulled once.
 */
export function MonthsStoreLayout({ children }: { children: ReactNode }) {
  return <MonthsStore>{children}</MonthsStore>;
}

/** Today in Paris (or the E2E suite's pinned day), for the months' bundles. */
export function useToday(): IsoDate {
  const today = useContext(TodayContext);
  if (!today) throw new Error("useToday: render inside MonthsStore");
  return today;
}

/**
 * `useBundle` for the months' screens: null (their loading state) until the
 * store has pulled to the end once, or sync is off (`firstPullDone`): a
 * fresh browser's half-pulled copy is never shown as the budget.
 */
export function useMonthsBundle<T>(
  bundle: (state: LocalState) => T,
  deps: DependencyList = [],
): T | null {
  const pulled = useStoreSelect((s) => firstPullDone(s.sync));
  const data = useBundle(bundle, deps);
  return pulled ? data : null;
}

/** Runs a command; resolves with its result, rejects with `CommandRefused` or the store's error. */
export function useRun(): <T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
) => Promise<ResultOf<T>> {
  const { run } = useStoreActions();
  const revision = useRecordRevision();
  return useCallback(
    async <T extends CommandType>(
      command: Extract<CommandInput, { type: T }>,
    ): Promise<ResultOf<T>> =>
      ownChange(async () => resultOf(await run(command)), revision),
    [run, revision],
  );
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
  // One value read, the store itself when `ensure` runs: a sync's status
  // (_envoi…_, its progress) renders no close screen (Phase 7, Y3).
  const needsOnline = useStoreSelect((s) => s.sync?.state !== "off");
  const latest = useLatestStore();
  const online = useOnline();
  const [catching, setCatching] = useState(false);
  const ensure = async () => {
    const gate = closeGate(latest().sync, online, Date.now());
    if (gate !== "catchUp") return gate === "ready";
    setCatching(true);
    try {
      return await catchUp({
        read: () => latest().sync,
        syncNow: () => latest().syncNow(),
      });
    } finally {
      setCatching(false);
    }
  };
  return {
    needsOnline,
    offline: needsOnline && !online,
    catching,
    ensure,
  };
}
