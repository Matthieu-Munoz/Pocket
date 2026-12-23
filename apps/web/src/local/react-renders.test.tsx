// A sync never re-renders the screens (Phase 7, sync-pass Y2; Review Focus
// 2 and 4): a status change (_envoi…_, the pull's progress, back to idle)
// moves the tab's snapshot, not its records. The hooks a screen reads its
// figures and its writes through (`useBundle`, `useLocalApi`,
// `StoreGated`, `useAutomaticEntries`) subscribe to what they show only:
// React re-renders a component when one of its `useSyncExternalStore`
// snapshots changes, so the test records each snapshot function a render
// used and asks it again after the change. No DOM renderer is installed
// (as react.test.tsx): React's hooks are a small harness here.
import type { Id, LocalState } from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useLatestStore } from "@/lib/latest-store";
import { useUnsent } from "@/sync-mode/data-home";
import { PendingBadgeFeed } from "@/ui/bars/pending-badge-feed";
import {
  useCaughtUp,
  useMonthsBundle,
  useRun as useMonthsRun,
} from "@/ui/close/months-store";
import {
  hasLoaded,
  useFirstPullDone,
  useLoadedBundle,
  useLoadedState,
  useRun,
  useStoreWriter,
} from "@/ui/plan/local-data";
import { useNavSync } from "@/ui/system/navigation-shell";
import { StoreGated } from "./gate";
import {
  useBundle,
  useOptionalStoreActions,
  useOptionalStoreSelect,
} from "./react";
import { useAutomaticEntries, useLocalApi } from "./run";
import type { SyncStatus } from "./sync";
import type { TabSnapshot, TabStore } from "./tabs";

const harness = vi.hoisted(() => ({
  active: false,
  context: null as unknown,
  memos: [] as { deps: readonly unknown[]; value: unknown }[],
  refs: [] as { current: unknown }[],
  states: [] as { value: unknown }[],
  cursor: 0,
  refCursor: 0,
  stateCursor: 0,
  /** Every snapshot function the render read, with what it answered. */
  reads: [] as { get: () => unknown; value: unknown }[],
}));
vi.mock("react", async (importOriginal) => {
  const real = await importOriginal<typeof import("react")>();
  const memo = <T,>(compute: () => T, deps: readonly unknown[]): T => {
    const at = harness.cursor++;
    const kept = harness.memos[at];
    if (
      kept &&
      kept.deps.length === deps.length &&
      kept.deps.every((d, i) => Object.is(d, deps[i]))
    ) {
      return kept.value as T;
    }
    const value = compute();
    harness.memos[at] = { deps, value };
    return value;
  };
  const external = <T,>(
    _subscribe: (listener: () => void) => () => void,
    getSnapshot: () => T,
  ): T => {
    const value = getSnapshot();
    harness.reads.push({ get: getSnapshot, value });
    return value;
  };
  const ref = <T,>(initial: T): { current: T } => {
    const at = harness.refCursor++;
    harness.refs[at] ??= { current: initial };
    return harness.refs[at] as { current: T };
  };
  const state = <T,>(initial: T | (() => T)) => {
    const at = harness.stateCursor++;
    harness.states[at] ??= {
      value: typeof initial === "function" ? (initial as () => T)() : initial,
    };
    const kept = harness.states[at];
    return [
      kept.value as T,
      (next: T) => {
        kept.value = next;
      },
    ] as const;
  };
  return {
    ...real,
    useState: <T,>(initial: T | (() => T)) =>
      (harness.active ? state : real.useState)(initial as never),
    useContext: (context: never) =>
      (harness.active ? () => harness.context : real.useContext)(context),
    useSyncExternalStore: <T,>(
      subscribe: (listener: () => void) => () => void,
      getSnapshot: () => T,
      getServerSnapshot?: () => T,
    ): T =>
      (harness.active ? external : real.useSyncExternalStore)(
        subscribe,
        getSnapshot,
        getServerSnapshot,
      ),
    useMemo: <T,>(compute: () => T, deps: readonly unknown[]): T =>
      (harness.active ? memo : real.useMemo)(compute, deps),
    useCallback: <T,>(fn: T, deps: readonly unknown[]): T =>
      (harness.active ? memo : real.useMemo)(() => fn, deps),
    useRef: <T,>(initial: T) =>
      (harness.active ? ref : real.useRef)(initial as never),
    useEffect: (fn: () => void, deps?: readonly unknown[]) =>
      (harness.active ? () => undefined : real.useEffect)(fn, deps),
  };
});

/** One render of `hook` against `tab` (null: outside a provider), keeping memos and refs across renders. */
function render<T>(tab: Partial<TabStore> | null, hook: () => T): T {
  harness.active = true;
  harness.context = tab && { tab, pocketId: "p" as Id, deviceId: "d" as Id };
  harness.cursor = 0;
  harness.refCursor = 0;
  harness.stateCursor = 0;
  harness.reads = [];
  try {
    return hook();
  } finally {
    harness.active = false;
  }
}

/**
 * Whether React would render the component again: a snapshot it read
 * answers something else now. Every one is asked, as each hook's own
 * subscription does.
 */
const wouldRender = () =>
  harness.reads
    .map((r) => !Object.is(r.get(), r.value))
    .some((changed) => changed);

afterEach(() => {
  harness.memos = [];
  harness.refs = [];
  harness.states = [];
});

const state = { all: () => [], records: () => [] } as unknown as LocalState;
const status = (over: Partial<SyncStatus>): SyncStatus =>
  ({
    state: "idle",
    unsent: 0,
    pulled: true,
    progress: null,
    lastSyncedAt: "2026-12-15T10:00:00.000Z",
    ...over,
  }) as unknown as SyncStatus;

function tab(): Partial<TabStore> & { snapshot: TabSnapshot } {
  return {
    snapshot: {
      phase: "ready",
      role: "leader",
      state,
      version: 3,
      sync: status({}),
      notes: [],
      error: null,
    },
    subscribe: () => () => {},
    run: vi.fn(async () => ({ result: null, writes: [], notes: [] })),
    syncNow: vi.fn(),
    retry: vi.fn(),
  } as unknown as Partial<TabStore> & { snapshot: TabSnapshot };
}

/** The sync moves: sending, a progress, then idle again, the records untouched. */
function syncMoves(t: { snapshot: TabSnapshot }, over: Partial<SyncStatus>) {
  t.snapshot = { ...t.snapshot, sync: status(over) };
}

describe("a sync status change doesn't re-render the screens (web)", () => {
  it("useBundle: not on a status change; on a change of the records", () => {
    const t = tab();
    render(t, () => useBundle((s) => s.all("transaction").length));
    syncMoves(t, { state: "syncing" });
    expect(wouldRender()).toBe(false);
    syncMoves(t, { state: "syncing", progress: 0.4 });
    expect(wouldRender()).toBe(false);
    t.snapshot = { ...t.snapshot, version: 4 };
    expect(wouldRender()).toBe(true);
  });

  it("useLocalApi: not on a status change, and the same writes object across renders", () => {
    const t = tab();
    const first = render(t, () => useLocalApi());
    syncMoves(t, { state: "syncing" });
    expect(wouldRender()).toBe(false);
    t.snapshot = { ...t.snapshot, version: 4 };
    expect(render(t, () => useLocalApi())).toBe(first);
  });

  it("StoreGated: its screen isn't rendered again on a status change, only when the gate moves", () => {
    const t = tab();
    let screens = 0;
    const gated = () =>
      StoreGated({
        fallback: null,
        children: () => {
          screens++;
          return null;
        },
      });
    render(t, gated);
    expect(screens).toBe(1);
    syncMoves(t, { state: "syncing" });
    expect(wouldRender()).toBe(false);
    syncMoves(t, { state: "offline" });
    expect(wouldRender()).toBe(false);
    t.snapshot = { ...t.snapshot, phase: "failed" };
    expect(wouldRender()).toBe(true);
  });

  it("resumes a held automatic pass once the incomplete pull finishes", () => {
    const t = tab();
    render(t, () => useAutomaticEntries());
    syncMoves(t, { state: "failed", pullIncomplete: true });
    expect(wouldRender()).toBe(true);
    render(t, () => useAutomaticEntries());
    syncMoves(t, { state: "syncing", pullIncomplete: true });
    expect(wouldRender()).toBe(false);
    syncMoves(t, { state: "idle", pullIncomplete: false });
    expect(wouldRender()).toBe(true);
    render(t, () => useAutomaticEntries());
    syncMoves(t, { state: "idle", lastSyncedAt: "2026-12-15T10:01:00.000Z" });
    expect(wouldRender()).toBe(false);
  });

  it("useAutomaticEntries: not on a status change", () => {
    const t = tab();
    render(t, () => useAutomaticEntries());
    syncMoves(t, { state: "syncing" });
    expect(wouldRender()).toBe(false);
  });
});

// The Plan screens', setup's and Comptes' hooks (`@/ui/plan/local-data`)
// read the optional hooks below, one value each, so no Plan screen, the line
// editor included, renders again on _envoi…_, a progress or the return to
// idle (Phase 7, Y3, web-screens WA2).
describe("outside a provider too (the Plan's hooks)", () => {
  it("useOptionalStoreSelect: one value; null snapshot outside a provider", () => {
    const t = tab();
    const pulled = render(t, () =>
      useOptionalStoreSelect((s) => s !== null && s.sync?.pulled === true),
    );
    expect(pulled).toBe(true);
    syncMoves(t, { state: "syncing" });
    expect(wouldRender()).toBe(false);
    syncMoves(t, { state: "syncing", progress: 0.4 });
    expect(wouldRender()).toBe(false);
    syncMoves(t, {});
    expect(wouldRender()).toBe(false);
    syncMoves(t, { pulled: false, lastPulledAt: null } as never);
    expect(wouldRender()).toBe(true);
    expect(render(null, () => useOptionalStoreSelect((s) => s))).toBeNull();
  });

  it("useOptionalStoreActions: no snapshot read, the same actions across syncs; null outside a provider", () => {
    const t = tab();
    const first = render(t, () => useOptionalStoreActions());
    expect(harness.reads).toEqual([]);
    syncMoves(t, { state: "syncing" });
    expect(render(t, () => useOptionalStoreActions())).toBe(first);
    expect(render(null, () => useOptionalStoreActions())).toBeNull();
  });

  it("what local-data's hooks become: not on a status change; on a change of the records", () => {
    const t = tab();
    render(t, () => {
      useOptionalStoreActions();
      useOptionalStoreSelect((s) => (s && hasLoaded(s) ? s.state : null));
      useOptionalStoreSelect((s) => s?.version ?? 0);
    });
    syncMoves(t, { state: "syncing" });
    expect(wouldRender()).toBe(false);
    syncMoves(t, { state: "syncing", progress: 0.4 });
    expect(wouldRender()).toBe(false);
    syncMoves(t, {});
    expect(wouldRender()).toBe(false);
    t.snapshot = { ...t.snapshot, version: 4 };
    expect(wouldRender()).toBe(true);
  });

  for (const [name, hook] of [
    ["useRun", useRun],
    ["useStoreWriter", useStoreWriter],
    ["useFirstPullDone", useFirstPullDone],
    ["useLoadedState", useLoadedState],
    [
      "useLoadedBundle",
      () => useLoadedBundle((s: LocalState) => s.all("account").length),
    ],
  ] as const) {
    it(`${name}: not on a status change`, () => {
      const t = tab();
      render(t, () => hook());
      syncMoves(t, { state: "syncing" });
      expect(wouldRender()).toBe(false);
    });
  }
});

// The months' screens (close, check-in, À venir, Réglages, reports) and the
// Comptes badge read the store through `months-store`'s hooks and the
// badge's feed: one value each, so a sync's status leaves them alone too
// (Phase 7, Y3).
describe("the months' hooks", () => {
  const hooks: [string, () => unknown][] = [
    ["useMonthsBundle", () => useMonthsBundle((s) => s.all("transaction"))],
    ["useRun (months)", () => useMonthsRun()],
    ["PendingBadgeFeed", () => PendingBadgeFeed()],
  ];
  for (const [name, hook] of hooks) {
    it(`${name}: not on a status change`, () => {
      const t = tab();
      render(t, hook);
      syncMoves(t, { state: "syncing" });
      expect(wouldRender()).toBe(false);
      syncMoves(t, { state: "syncing", progress: 0.4 });
      expect(wouldRender()).toBe(false);
    });
  }

  it("useRun (months): the same function across syncs", () => {
    const t = tab();
    const first = render(t, () => useMonthsRun());
    syncMoves(t, { state: "syncing" });
    expect(render(t, () => useMonthsRun())).toBe(first);
  });
});

// The rest of the ledger's Y3 list (Phase 7, fix round): the close's
// catch-up, the screens that read the store's latest copy when they act
// (keys, devices, the turn-off), the sidebar's sync status and the
// data-home's count read one value each, so a sync's progress renders none.
describe("the close's catch-up and the store read when acting", () => {
  it("useCaughtUp: not on a status change", () => {
    const t = tab();
    render(t, () => useCaughtUp());
    syncMoves(t, { state: "syncing" });
    expect(wouldRender()).toBe(false);
    syncMoves(t, { state: "syncing", progress: 0.4 });
    expect(wouldRender()).toBe(false);
    syncMoves(t, { state: "off" });
    expect(wouldRender()).toBe(true);
  });

  it("useCaughtUp: ensure reads the sync as it is when called", async () => {
    const t = tab();
    syncMoves(t, { state: "failed" });
    const { ensure } = render(t, () => useCaughtUp());
    syncMoves(t, { state: "off" });
    // The store's notification: React asks each snapshot again (no render yet).
    wouldRender();
    await expect(ensure()).resolves.toBe(true);
    expect(t.syncNow).not.toHaveBeenCalled();
  });

  it("useLatestStore: not on a status change; the getter reads the latest snapshot", () => {
    const t = tab();
    const read = render(t, () => useLatestStore());
    syncMoves(t, { state: "syncing", progress: 0.4 });
    expect(wouldRender()).toBe(false);
    expect(read().sync?.progress).toBe(0.4);
    expect(read().phase).toBe("ready");
    read().syncNow();
    expect(t.syncNow).toHaveBeenCalledTimes(1);
  });

  it("useNavSync: not on a progress tick, on a change of state", () => {
    const t = tab();
    syncMoves(t, { state: "syncing" });
    render(t, () => useNavSync());
    syncMoves(t, { state: "syncing", progress: 0.4 });
    expect(wouldRender()).toBe(false);
    syncMoves(t, { state: "idle" });
    expect(wouldRender()).toBe(true);
  });

  it("the data-home's count: not on a status change", () => {
    const t = tab();
    render(t, () => useUnsent());
    syncMoves(t, { state: "syncing", progress: 0.4 });
    expect(wouldRender()).toBe(false);
    syncMoves(t, { unsent: 2 });
    expect(wouldRender()).toBe(true);
  });
});

it("retries automatic payments when a second completed pull supplies missing custom keys", () => {
  const t = tab();
  let present = false;
  const snapshot = () => ({
    ...t.snapshot,
    state: {
      all: () => [{ id: "split", instalmentOverrideIds: ["override"] }],
      record: () => (present ? { data: { amount: 30000 } } : null),
    } as unknown as LocalState,
    version: t.snapshot.version + 1,
  });
  t.snapshot = snapshot();
  render(t, () => useAutomaticEntries());
  syncMoves(t, { state: "syncing" });
  expect(wouldRender()).toBe(false);
  t.snapshot = snapshot();
  expect(wouldRender()).toBe(false);
  present = true;
  t.snapshot = snapshot();
  expect(wouldRender()).toBe(true);
});

it("retries after a complete plan arrives on a subsequent pull without rerunning for idle sync", () => {
  const t = tab();
  syncMoves(t, { receivedPlanVersion: 0 });
  render(t, () => useAutomaticEntries());
  syncMoves(t, { receivedPlanVersion: 0, state: "syncing" });
  expect(wouldRender()).toBe(false);
  syncMoves(t, { receivedPlanVersion: 1 });
  expect(wouldRender()).toBe(true);
});
