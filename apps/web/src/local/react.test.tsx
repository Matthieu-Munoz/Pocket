// The hooks screens use (plan, Task WS1, Step 2): useStore() and
// useBundle(bundleFn). Rendered on the server here (no DOM in these tests):
// the store opens only in the browser, so the first render reads "opening".
// What a browser render does after that (a new snapshot, a new version) runs
// the hooks against a stand-in tab, with React's hooks replaced by a small
// harness (`renderHook`): no DOM renderer is installed.
import type { Id, IsoDate, LocalState } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { turnedOffKey } from "@/sync-mode/logic";
import { signOutAndWipe } from "./leave";
import {
  keepIdentity,
  LocalStoreHost,
  LocalStoreIdentity,
  LocalStoreProvider,
  useBundle,
  useLocalUnsent,
  useLocalWipe,
  useStore,
  useToday,
} from "./react";
import type { TabSnapshot, TabStore } from "./tabs";
import * as wipe from "./wipe";
import * as wipeMark from "./wipe-mark";

/** While `active`, React's useContext, useSyncExternalStore and useMemo are the harness's. */
const harness = vi.hoisted(() => ({
  active: false,
  context: null as unknown,
  memos: [] as { deps: readonly unknown[]; value: unknown }[],
  cursor: 0,
}));
vi.mock("react", async (importOriginal) => {
  const real = await importOriginal<typeof import("react")>();
  // Each wrapper picks React's hook or the harness's, then calls it: the
  // pick, not a hook call, is what depends on `active`.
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
  ): T => getSnapshot();
  return {
    ...real,
    useContext: (context: never) => {
      const pick = harness.active ? () => harness.context : real.useContext;
      return pick(context);
    },
    useSyncExternalStore: <T,>(
      subscribe: (listener: () => void) => () => void,
      getSnapshot: () => T,
      getServerSnapshot?: () => T,
    ): T => {
      const pick = harness.active ? external : real.useSyncExternalStore;
      return pick(subscribe, getSnapshot, getServerSnapshot);
    },
    useMemo: <T,>(compute: () => T, deps: readonly unknown[]): T => {
      const pick = harness.active ? memo : real.useMemo;
      return pick(compute, deps);
    },
  };
});

/** One render of `hook` against `tab`, keeping memos across renders. */
function renderHook<T>(
  tab: Partial<TabStore>,
  hook: () => T,
  pocketId?: Id,
): T {
  harness.active = true;
  harness.context = { tab, pocketId };
  harness.cursor = 0;
  try {
    return hook();
  } finally {
    harness.active = false;
  }
}

afterEach(() => {
  harness.memos = [];
});

function Phase() {
  const store = useStore();
  const count = useBundle(
    (state: LocalState) => state.all("transaction").length,
  );
  return (
    <p>
      {store.phase}/{count === null ? "none" : count}
    </p>
  );
}

describe("useStore and useBundle", () => {
  it("throw outside a LocalStoreProvider", () => {
    expect(() => renderToStaticMarkup(<Phase />)).toThrow(/LocalStoreProvider/);
  });

  it("read 'opening' and no bundle until the store opens in the browser", () => {
    const html = renderToStaticMarkup(
      <LocalStoreProvider
        pocketId={"0193a5b2-7c00-7000-8000-000000000001" as Id}
        deviceId={"0193a5b2-7c00-7000-8000-0000000000d1" as Id}
      >
        <Phase />
      </LocalStoreProvider>,
    );
    expect(html).toBe("<p>opening/none</p>");
  });

  it("read 'locked' with no store when the session has no device yet", () => {
    const html = renderToStaticMarkup(
      <LocalStoreProvider
        pocketId={"0193a5b2-7c00-7000-8000-000000000001" as Id}
        deviceId={null}
      >
        <Phase />
      </LocalStoreProvider>,
    );
    expect(html).toBe("<p>locked/none</p>");
  });

  it("read 'opening' while the session's Pocket is still on its way (no pocket yet)", () => {
    const html = renderToStaticMarkup(
      <LocalStoreProvider pocketId={null} deviceId={null}>
        <Phase />
      </LocalStoreProvider>,
    );
    expect(html).toBe("<p>opening/none</p>");
  });
});

describe("LocalStoreHost and LocalStoreIdentity", () => {
  // The app's layout: the host above the page and Add's dialog alike, the
  // identity streamed in from the page's Suspense (the session read).
  it("is a provider before the identity lands: 'opening', the identity renders nothing", () => {
    const html = renderToStaticMarkup(
      <LocalStoreHost>
        <LocalStoreIdentity
          pocketId={"0193a5b2-7c00-7000-8000-000000000001" as Id}
          deviceId={"0193a5b2-7c00-7000-8000-0000000000d1" as Id}
          pinnedToday={"2026-12-10" as IsoDate}
        />
        <Phase />
      </LocalStoreHost>,
    );
    expect(html).toBe(
      '<span hidden="" data-local-store="opening" data-local-sync="" data-local-synced-at="" data-local-tab=""></span><p>opening/none</p>',
    );
  });

  it("a gate mounted again with the same device (setup ↔ the app, one segment to another) keeps the store: the same identity, so no new TabStore", () => {
    const a = {
      pocketId: "0193a5b2-7c00-7000-8000-000000000001" as Id,
      deviceId: "0193a5b2-7c00-7000-8000-0000000000d1" as Id,
      devKey: null,
      pinnedToday: "2026-12-10" as IsoDate,
    };
    expect(keepIdentity(a, { ...a })).toBe(a);
    expect(keepIdentity(a, { ...a, devKey: undefined })).toBe(a);
    expect(keepIdentity(null, a)).toBe(a);
    const other = {
      ...a,
      deviceId: "0193a5b2-7c00-7000-8000-0000000000d2" as Id,
    };
    expect(keepIdentity(a, other)).toBe(other);
  });

  it("the identity throws outside a host", () => {
    expect(() =>
      renderToStaticMarkup(
        <LocalStoreIdentity
          pocketId={"0193a5b2-7c00-7000-8000-000000000001" as Id}
          deviceId={null}
        />,
      ),
    ).toThrow(/LocalStoreHost/);
  });
});

function Today() {
  return <p>{useToday()}</p>;
}

describe("useToday", () => {
  it("is the server's pinned today when there is one", () => {
    const html = renderToStaticMarkup(
      <LocalStoreProvider
        pocketId={"0193a5b2-7c00-7000-8000-000000000001" as Id}
        deviceId={null}
        pinnedToday={"2026-12-10" as IsoDate}
      >
        <Today />
      </LocalStoreProvider>,
    );
    expect(html).toBe("<p>2026-12-10</p>");
  });

  it("is today in Paris otherwise", () => {
    vi.useFakeTimers({ now: new Date("2026-12-31T23:30:00Z") });
    try {
      const html = renderToStaticMarkup(
        <LocalStoreProvider
          pocketId={"0193a5b2-7c00-7000-8000-000000000001" as Id}
          deviceId={null}
        >
          <Today />
        </LocalStoreProvider>,
      );
      expect(html).toBe("<p>2027-01-01</p>");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("useToday on a wrong clock (R4, C-3)", () => {
  it("is today at the store's corrected clock: a browser set to 2030 still defaults to the relay's day", () => {
    vi.useFakeTimers({ now: new Date("2030-06-15T10:00:00Z") });
    try {
      const offset =
        Date.parse("2026-12-10T18:00:00Z") - Date.parse("2030-06-15T10:00:00Z");
      const today = renderHook(
        { snapshot: { clockOffsetMs: offset } } as Partial<TabStore>,
        () => useToday(),
      );
      expect(today).toBe("2026-12-10");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("after the store opens (the browser's renders)", () => {
  const rows: unknown[] = [{ id: "t1" }];
  // The store keeps one state object and bumps `version` on every change.
  const state = { all: () => rows } as unknown as LocalState;
  const snapshot = (version: number): TabSnapshot => ({
    phase: "ready",
    role: "leader",
    state,
    version,
    sync: null,
    notes: [],
    error: null,
    clockOffsetMs: 0,
  });

  it("useBundle recomputes after a change (a new version, the same state), and when a dep does, not otherwise", () => {
    const tab = { snapshot: snapshot(1), subscribe: () => () => {} };
    let computed = 0;
    const count = (extra: number) =>
      useBundle(
        (s) => {
          computed++;
          return s.all("transaction").length + extra;
        },
        [extra],
      );

    expect(renderHook(tab, () => count(0))).toBe(1);
    expect(renderHook(tab, () => count(0))).toBe(1);
    expect(computed).toBe(1);

    rows.push({ id: "t2" });
    tab.snapshot = snapshot(2);
    expect(renderHook(tab, () => count(0))).toBe(2);
    expect(computed).toBe(2);

    expect(renderHook(tab, () => count(10))).toBe(12);
    expect(computed).toBe(3);
  });

  it("useStore's retry() asks this tab's store to open again", () => {
    const retry = vi.fn();
    const tab = {
      snapshot: { ...snapshot(1), phase: "failed" as const, error: "x" },
      subscribe: () => () => {},
      retry,
    };
    const store = renderHook(tab, () => useStore());
    expect(store.phase).toBe("failed");
    store.retry();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe("an unresolved local-only request", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("blocks sign-out and direct deletion until keep finishes, even for an empty outbox", async () => {
    const pocket = "one" as Id;
    let kept = false;
    vi.stubGlobal("localStorage", {
      getItem: (key: string) =>
        key === turnedOffKey(pocket)
          ? JSON.stringify({
              homeId: "home",
              homeLabel: "Phone",
              pulledSeq: 9,
              kept,
            })
          : null,
    });
    const close = vi.fn(async () => {});
    const signOut = vi.fn();
    const remove = vi.spyOn(wipeMark, "wipeNoted").mockResolvedValue();
    const count = vi.spyOn(wipe, "unsentInBrowser").mockResolvedValue(0);
    const logout = vi.fn(async () => {});
    const actions = renderHook(
      { close, signOut },
      () => ({
        wipe: useLocalWipe(),
        unsent: useLocalUnsent(),
        logout,
      }),
      pocket,
    );
    await expect(signOutAndWipe(actions)).rejects.toThrow();
    await expect(actions.wipe()).rejects.toThrow();
    expect(logout).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(await renderHook({}, useLocalUnsent, "two" as Id)()).toBe(0);
    kept = true;
    count.mockResolvedValue(2);
    await expect(signOutAndWipe(actions)).rejects.toMatchObject({ unsent: 2 });
    expect(remove).not.toHaveBeenCalled();
    await signOutAndWipe({ ...actions, lossConfirmed: true });
    expect(logout).toHaveBeenCalledOnce();
    // The other tabs close theirs before this browser's copy goes.
    expect(signOut).toHaveBeenCalledBefore(remove);
    expect(remove.mock.calls[0]?.[0].pocketId).toBe(pocket);
    // A confirmed removal doesn't wait for a turn-off still being checked.
    kept = false;
    remove.mockClear();
    await expect(actions.wipe()).rejects.toThrow();
    await actions.wipe({ confirmed: true });
    expect(remove).toHaveBeenCalledOnce();
  });
});
